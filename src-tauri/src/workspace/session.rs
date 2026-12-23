use std::{sync::Arc, time::Duration};

use super::Workspace;
use crate::{
    auth::{
        loopback::Loopback,
        oauth::{Authenticator, OAuthConfig, SignInRequest},
    },
    drive::client::DriveClient,
    dto::{Account, Session, SignOutResult},
    error::{AppError, ErrorCode, Result},
};

const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(5 * 60);

impl Workspace {
    /// Khôi phục phiên đã lưu. Phiên hết hạn thì xoá và báo lỗi một lần.
    pub async fn session(&self) -> Result<Session> {
        let Some(config) = &self.config else {
            return Ok(Session { configured: false, account: None });
        };
        let client = match self.client() {
            Ok(client) => client,
            Err(_) => match self.store.load()? {
                Some(token) => self.connect(Authenticator::new(self.http.clone(), config.clone(), token)),
                None => return Ok(Session { configured: true, account: None }),
            },
        };
        match client.about().await {
            Ok((account, _)) => {
                self.set_client(Some(client));
                Ok(Session { configured: true, account: Some(account) })
            }
            Err(error) => {
                if error.code == ErrorCode::AuthExpired {
                    self.forget()?;
                }
                Err(error)
            }
        }
    }

    /// `open` mở địa chỉ đăng nhập bằng trình duyệt hệ thống.
    pub async fn sign_in(&self, open: impl FnOnce(&str) -> Result<()>) -> Result<Account> {
        let config = self.config.clone().ok_or_else(|| AppError::new(ErrorCode::NotConfigured, "thiếu OAuth client"))?;
        let work = tokio::time::timeout(SIGN_IN_TIMEOUT, self.authorize(config, open));
        match self.signing_in.run(work).await {
            None => Err(AppError::new(ErrorCode::SignInCancelled, "đã huỷ đăng nhập")),
            Some(Err(_)) => Err(AppError::new(ErrorCode::SignInTimeout, "quá thời gian chờ")),
            Some(Ok(result)) => result,
        }
    }

    async fn authorize(&self, config: OAuthConfig, open: impl FnOnce(&str) -> Result<()>) -> Result<Account> {
        let loopback = Loopback::bind().await?;
        let request = SignInRequest::new(&config, &loopback.redirect_uri)?;
        open(&request.url)?;
        let code = loopback.wait_for_code(&request.state).await?;
        let auth = Authenticator::exchange(self.http.clone(), config, &request, &code).await?;
        let client = self.connect(auth);
        let (account, _) = client.about().await?;
        self.store.save(client.auth.refresh_token())?;
        self.set_data(None);
        self.set_client(Some(client));
        Ok(account)
    }

    pub fn cancel_sign_in(&self) {
        self.signing_in.cancel();
    }

    pub async fn sign_out(&self) -> Result<SignOutResult> {
        self.cancel_scan();
        let _busy = self.busy.lock().await;
        let revoked = match self.client() {
            Ok(client) => client.auth.revoke().await.is_ok(),
            Err(_) => true,
        };
        self.forget()?;
        Ok(SignOutResult { revoked })
    }

    fn connect(&self, auth: Authenticator) -> Arc<DriveClient> {
        Arc::new(DriveClient::new(self.http.clone(), auth, &self.api))
    }

    fn forget(&self) -> Result<()> {
        self.stop_transfers();
        self.set_client(None);
        self.set_data(None);
        self.store.clear()
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::{auth::oauth::DRIVE_SCOPE, workspace::testing::workspace};

    async fn server() -> MockServer {
        let server = MockServer::start().await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(
                json!({"access_token": "a", "expires_in": 3600, "refresh_token": "new", "scope": DRIVE_SCOPE}),
            ))
            .mount(&server)
            .await;
        Mock::given(path("/about"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"user": {"displayName": "An", "emailAddress": "an@example.com"}})))
            .mount(&server)
            .await;
        server
    }

    /// Đóng vai trình duyệt: lấy redirect_uri và state từ địa chỉ rồi gọi lại app.
    fn browser(url: &str) -> Result<()> {
        let url = url::Url::parse(url).unwrap();
        let param = |name: &str| url.query_pairs().find(|(k, _)| k == name).unwrap().1.into_owned();
        let callback = format!("{}/?state={}&code=c", param("redirect_uri"), param("state"));
        tokio::spawn(async move { crate::drive::http::plain().get(callback).send().await });
        Ok(())
    }

    #[tokio::test]
    async fn signs_in_stores_token_and_signs_out() {
        let server = server().await;
        Mock::given(path("/revoke")).respond_with(ResponseTemplate::new(200)).expect(1).mount(&server).await;
        let (workspace, _dir) = workspace(&server.uri());
        workspace.forget().unwrap();
        assert!(workspace.session().await.unwrap().account.is_none());

        assert_eq!(workspace.sign_in(browser).await.unwrap().name, "An");
        assert_eq!(workspace.store.load().unwrap().as_deref(), Some("new"));
        workspace.set_client(None);
        assert_eq!(workspace.session().await.unwrap().account.unwrap().email, "an@example.com");

        assert!(workspace.sign_out().await.unwrap().revoked);
        assert_eq!(workspace.store.load().unwrap(), None);
    }

    #[tokio::test]
    async fn sign_in_can_be_cancelled() {
        let server = server().await;
        let (workspace, _dir) = workspace(&server.uri());
        let (result, _) = tokio::join!(workspace.sign_in(|_| Ok(())), async {
            tokio::time::sleep(Duration::from_millis(50)).await;
            workspace.cancel_sign_in();
        });
        assert_eq!(result.unwrap_err().code, ErrorCode::SignInCancelled);
    }

    #[tokio::test]
    async fn sign_out_offline_still_clears_device() {
        let (workspace, _dir) = workspace("http://127.0.0.1:9");
        assert!(!workspace.sign_out().await.unwrap().revoked);
        assert_eq!(workspace.store.load().unwrap(), None);
    }

    #[tokio::test]
    async fn expired_session_is_reported_once() {
        let server = MockServer::start().await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(400).set_body_json(json!({"error": "invalid_grant"})))
            .mount(&server)
            .await;
        let (workspace, _dir) = workspace(&server.uri());
        assert_eq!(workspace.session().await.unwrap_err().code, ErrorCode::AuthExpired);
        assert!(workspace.session().await.unwrap().account.is_none());
    }
}
