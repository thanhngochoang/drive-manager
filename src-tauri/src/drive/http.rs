//! HTTP client chỉ chấp nhận HTTPS và các bộ mã TLS có khoá 256-bit.
use std::{sync::Arc, time::Duration};

use rustls::{crypto::aws_lc_rs, CipherSuite, ClientConfig, RootCertStore};

use crate::error::{AppError, ErrorCode, Result};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);

pub fn secure() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .https_only(true)
        .tls_backend_preconfigured(tls_config()?)
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(AppError::from)
}

fn tls_config() -> Result<ClientConfig> {
    let mut provider = aws_lc_rs::default_provider();
    provider.cipher_suites.retain(|suite| {
        matches!(
            suite.suite(),
            CipherSuite::TLS13_AES_256_GCM_SHA384
                | CipherSuite::TLS13_CHACHA20_POLY1305_SHA256
                | CipherSuite::TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384
                | CipherSuite::TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384
                | CipherSuite::TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256
                | CipherSuite::TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256
        )
    });
    let mut config = ClientConfig::builder_with_provider(Arc::new(provider))
        .with_safe_default_protocol_versions()
        .map_err(|e| AppError::new(ErrorCode::Unknown, e.to_string()))?
        .with_root_certificates(RootCertStore::from_iter(webpki_roots::TLS_SERVER_ROOTS.iter().cloned()))
        .with_no_client_auth();
    config.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
    Ok(config)
}

/// Client cho máy chủ giả chạy HTTP trong test.
#[cfg(test)]
pub fn plain() -> reqwest::Client {
    reqwest::Client::builder().tls_backend_preconfigured(tls_config().unwrap()).no_proxy().build().unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_256_bit_suites_are_enabled() {
        let config = tls_config().unwrap();
        let names: Vec<_> =
            config.crypto_provider().cipher_suites.iter().map(|s| format!("{:?}", s.suite())).collect();
        assert!(!names.is_empty());
        assert!(names.iter().all(|n| n.contains("AES_256") || n.contains("CHACHA20")), "{names:?}");
    }

    #[tokio::test]
    async fn refuses_plain_http() {
        assert!(secure().unwrap().get("http://127.0.0.1:9").send().await.is_err());
    }

    /// Cần mạng: `cargo test -- --ignored`. Không gửi thông tin đăng nhập.
    #[tokio::test]
    #[ignore]
    async fn google_accepts_our_tls_settings() {
        for url in ["https://www.googleapis.com/drive/v3/about?fields=user", "https://oauth2.googleapis.com/token"] {
            let status = secure().unwrap().get(url).send().await.unwrap().status();
            assert!(status.is_client_error(), "{url}: {status}");
        }
    }
}
