//! AES-256-GCM. Định dạng: 12 byte nonce rồi đến dữ liệu mã hoá kèm thẻ xác thực.
use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};

pub const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;

#[derive(Debug, PartialEq)]
pub struct CryptoError;

/// `context` ràng buộc dữ liệu với mục đích của nó, nên không thể tráo file này thành file kia.
pub fn encrypt(key: &[u8; KEY_LEN], context: &[u8], plain: &[u8]) -> Result<Vec<u8>, CryptoError> {
    let nonce: [u8; NONCE_LEN] = rand::random();
    let sealed = Aes256Gcm::new(key.into())
        .encrypt(&Nonce::from(nonce), Payload { msg: plain, aad: context })
        .map_err(|_| CryptoError)?;
    Ok([nonce.as_slice(), &sealed].concat())
}

pub fn decrypt(key: &[u8; KEY_LEN], context: &[u8], data: &[u8]) -> Result<Vec<u8>, CryptoError> {
    let (nonce, sealed) = data.split_first_chunk::<NONCE_LEN>().ok_or(CryptoError)?;
    Aes256Gcm::new(key.into())
        .decrypt(&Nonce::from(*nonce), Payload { msg: sealed, aad: context })
        .map_err(|_| CryptoError)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_with_fresh_nonce() {
        let key = [7; KEY_LEN];
        let (a, b) = (encrypt(&key, b"c", b"token").unwrap(), encrypt(&key, b"c", b"token").unwrap());
        assert_ne!(a, b);
        assert_eq!(decrypt(&key, b"c", &a).unwrap(), b"token");
    }

    #[test]
    fn rejects_tampering_wrong_key_and_truncation() {
        let key = [7; KEY_LEN];
        let mut data = encrypt(&key, b"c", b"token").unwrap();
        assert_eq!(decrypt(&[8; KEY_LEN], b"c", &data), Err(CryptoError));
        assert_eq!(decrypt(&key, b"c", &data[..5]), Err(CryptoError));
        assert_eq!(decrypt(&key, b"other", &data), Err(CryptoError));
        *data.last_mut().unwrap() ^= 1;
        assert_eq!(decrypt(&key, b"c", &data), Err(CryptoError));
    }
}
