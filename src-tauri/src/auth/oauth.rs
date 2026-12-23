//! OAuth 2.0 cho ứng dụng desktop: trình duyệt hệ thống, PKCE S256, kiểm tra state.
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use tokio::sync::Mutex;

use crate::error::{AppError, ErrorCode, Result};

pub const DRIVE_SCOPE: &str = "https://www.googleapis.com/auth/drive";
/// Làm mới sớm để token không hết hạn giữa chừng một yêu cầu.
const EXPIRY_MARGIN: Duration = Duration::from_secs(60);

#[derive(Clone)]
pub struct OAuthConfig {
    pub client_id: String,
    pub client_secret: Option<String>,
    pub auth_url: String,
    pub token_url: String,
    pub revoke_url: String,
}

impl OAuthConfig {
    /// Client do build.rs đưa vào lúc build; None nếu thiếu.
    pub fn from_build() -> Option<Self> {
        let present = |v: Option<&str>| v.map(str::trim).filter(|v| !v.is_empty()).map(str::to_owned);
        Some(Self {
            client_id: present(option_env!("GOOGLE_CLIENT_ID"))?,
            client_secret: present(option_env!("GOOGLE_CLIENT_SECRET")),
            auth_url: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token_url: "https://oauth2.googleapis.com/token".into(),
            revoke_url: "https://oauth2.googleapis.com/revoke".into(),
        })
    }
}

pub struct SignInRequest {
    pub url: String,
    pub state: String,
    verifier: String,
    redirect_uri: String,
}

impl SignInRequest {
    pub fn new(config: &OAuthConfig, redirect_uri: &str) -> Result<Self> {
        let (verifier, state) = (random_text(), random_text());
        let url = url::Url::parse_with_params(
            &config.auth_url,
            [
                ("client_id", config.client_id.as_str()),
                ("redirect_uri", redirect_uri),
                ("response_type", "code"),
                ("scope", DRIVE_SCOPE),
                ("state", &state),
                ("code_challenge", &challenge(&verifier)),
                ("code_challenge_method", "S256"),
                ("access_type", "offline"),
                ("prompt", "consent select_account"),
            ],
        )
        .map_err(|e| AppError::new(ErrorCode::Unknown, e.to_string()))?;
        Ok(Self { url: url.into(), state, verifier, redirect_uri: redirect_uri.into() })
    }
}

fn random_text() -> String {
    URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

fn challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    expires_in: u64,
    refresh_token: Option<String>,
    scope: Option<String>,
}

struct AccessToken {
    value: String,
    expires: Instant,
}

impl From<&TokenResponse> for AccessToken {
    fn from(token: &TokenResponse) -> Self {
        Self { value: token.access_token.clone(), expires: Instant::now() + Duration::from_secs(token.expires_in) }
    }
}

/// Giữ refresh token và tự làm mới access token khi cần.
pub struct Authenticator {
    http: reqwest::Client,
    config: OAuthConfig,
    refresh_token: String,
    access: Mutex<Option<AccessToken>>,
}

impl Authenticator {
    pub fn new(http: reqwest::Client, config: OAuthConfig, refresh_token: String) -> Self {
        Self { http, config, refresh_token, access: Mutex::new(None) }
    }

    pub async fn exchange(
        http: reqwest::Client,
        config: OAuthConfig,
        request: &SignInRequest,
        code: &str,
    ) -> Result<Self> {
        let token = request_token(
            &http,
            &config,
            &[
                ("grant_type", "authorization_code"),
                ("code", code),
                ("code_verifier", &request.verifier),
                ("redirect_uri", &request.redirect_uri),
            ],
        )
        .await?;
        // Màn hình Google cho phép bỏ tích từng quyền.
        let granted = token.scope.as_deref().unwrap_or_default().split(' ').any(|s| s == DRIVE_SCOPE);
        if !granted {
            return Err(AppError::new(ErrorCode::PermissionDenied, "chưa cấp quyền Drive"));
        }
        let access = AccessToken::from(&token);
        let refresh_token = token
            .refresh_token
            .ok_or_else(|| AppError::new(ErrorCode::Unknown, "Google không trả refresh token"))?;
        Ok(Self { http, config, refresh_token, access: Mutex::new(Some(access)) })
    }

    pub fn refresh_token(&self) -> &str {
        &self.refresh_token
    }

    pub async fn access_token(&self) -> Result<String> {
        let mut access = self.access.lock().await;
        if let Some(token) = access.as_ref().filter(|t| t.expires > Instant::now() + EXPIRY_MARGIN) {
            return Ok(token.value.clone());
        }
        let form = [("grant_type", "refresh_token"), ("refresh_token", self.refresh_token.as_str())];
        let token = request_token(&self.http, &self.config, &form).await?;
        Ok(access.insert(AccessToken::from(&token)).value.clone())
    }

    /// Bỏ token vừa bị từ chối, trừ khi yêu cầu song song khác đã làm mới.
    pub async fn reject(&self, rejected: &str) {
        let mut access = self.access.lock().await;
        if access.as_ref().is_some_and(|t| t.value == rejected) {
            *access = None;
        }
    }

    pub async fn revoke(&self) -> Result<()> {
        let form = [("token", self.refresh_token.as_str())];
        let response = self.http.post(&self.config.revoke_url).form(&form).send().await?;
        // 400: token đã hết hạn hoặc đã bị thu hồi, kết quả như mong muốn.
        if response.status().is_success() || response.status() == 400 {
            Ok(())
        } else {
            Err(AppError::new(ErrorCode::Unknown, format!("thu hồi thất bại: {}", response.status())))
        }
    }
}

async fn request_token(http: &reqwest::Client, config: &OAuthConfig, params: &[(&str, &str)]) -> Result<TokenResponse> {
    let mut form = params.to_vec();
    form.push(("client_id", &config.client_id));
    if let Some(secret) = &config.client_secret {
        form.push(("client_secret", secret));
    }
    let response = http.post(&config.token_url).form(&form).send().await?;
    let status = response.status();
    if status.is_success() {
        return Ok(response.json().await?);
    }
    #[derive(Deserialize, Default)]
    struct TokenError {
        #[serde(default)]
        error: String,
    }
    let error = response.json::<TokenError>().await.unwrap_or_default().error;
    let code = match error.as_str() {
        "invalid_grant" => ErrorCode::AuthExpired,
        "invalid_client" | "unauthorized_client" => ErrorCode::NotConfigured,
        _ if status == 429 => ErrorCode::RateLimited,
        _ if status.is_server_error() => ErrorCode::Offline,
        _ => ErrorCode::Unknown,
    };
    Err(AppError::new(code, format!("máy chủ đăng nhập trả {status} {error}")))
}

#[cfg(test)]
pub mod testing {
    use super::*;

    pub fn config(base: &str) -> OAuthConfig {
        OAuthConfig {
            client_id: "client".into(),
            client_secret: Some("test-secret".into()),
            auth_url: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token_url: format!("{base}/token"),
            revoke_url: format!("{base}/revoke"),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;

    #[test]
    fn pkce_matches_rfc_7636_example() {
        assert_eq!(
            challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn sign_in_url_has_pkce_and_unique_state() {
        let config = testing::config("http://x");
        let (a, b) = (
            SignInRequest::new(&config, "http://127.0.0.1:1").unwrap(),
            SignInRequest::new(&config, "http://127.0.0.1:1").unwrap(),
        );
        assert_ne!(a.state, b.state);
        assert!(a.url.contains("code_challenge_method=S256"));
        assert!(!a.url.contains(&a.verifier) && !a.url.contains("test-secret"));
    }

    #[tokio::test]
    async fn exchange_requires_drive_scope() {
        for (scope, ok) in [(DRIVE_SCOPE, true), ("openid", false)] {
            let server = MockServer::start().await;
            Mock::given(path("/token"))
                .and(body_string_contains("code_verifier="))
                .respond_with(ResponseTemplate::new(200).set_body_json(
                    json!({"access_token": "a", "expires_in": 3600, "refresh_token": "r", "scope": scope}),
                ))
                .mount(&server)
                .await;
            let config = testing::config(&server.uri());
            let request = SignInRequest::new(&config, "http://127.0.0.1:1").unwrap();
            let result = Authenticator::exchange(crate::drive::http::plain(), config, &request, "code").await;
            assert_eq!(result.is_ok(), ok);
        }
    }

    #[tokio::test]
    async fn caches_access_token_and_reports_expired_session() {
        let server = MockServer::start().await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "a", "expires_in": 3600})))
            .up_to_n_times(1)
            .mount(&server)
            .await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(400).set_body_json(json!({"error": "invalid_grant"})))
            .mount(&server)
            .await;
        let auth = Authenticator::new(crate::drive::http::plain(), testing::config(&server.uri()), "r".into());
        assert_eq!(auth.access_token().await.unwrap(), "a");
        assert_eq!(auth.access_token().await.unwrap(), "a");
        auth.reject("a").await;
        assert_eq!(auth.access_token().await.unwrap_err().code, ErrorCode::AuthExpired);
    }
}
