//! Đổi tên file hoặc folder.
use unicode_normalization::UnicodeNormalization;

use super::{progress::WorkGuard, Workspace};
use crate::{
    dto::DriveItem,
    error::{AppError, ErrorCode, Result},
};

impl Workspace {
    /// Drive cho phép trùng tên, nhưng app không tự tạo thêm folder hay file trùng tên.
    pub async fn rename(&self, id: &str, name: &str) -> Result<DriveItem> {
        let _working = WorkGuard::new(&self.working);
        let name: String = name.trim().nfc().collect();
        if name.is_empty() {
            return Err(AppError::new(ErrorCode::BadRequest, "tên trống"));
        }
        let missing = || AppError::new(ErrorCode::NotFound, "không tìm thấy mục cần đổi tên");
        self.read(|data| {
            let file = data.index.get(id).filter(|f| !f.trashed).ok_or_else(missing)?;
            let taken = data.index.live().any(|other| {
                other.id != file.id
                    && other.is_folder() == file.is_folder()
                    && !file.parents.is_empty()
                    && other.parents.first() == file.parents.first()
                    && other.name.nfc().eq(name.chars())
            });
            if taken { Err(AppError::new(ErrorCode::NameTaken, "trùng tên trong cùng folder")) } else { Ok(()) }
        })?;
        let file = self.client()?.rename(id, &name).await?;
        self.change(|data| data.index.update(vec![file]));
        self.read(|data| data.index.get(id).map(|file| data.index.item(file)).ok_or_else(missing))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, ResponseTemplate};

    use crate::{analysis::testing::*, drive::models::FOLDER_MIME, error::ErrorCode, workspace::testing::scanned};

    #[tokio::test]
    async fn renames_unless_the_name_is_taken() {
        let (server, workspace, _dir) = scanned(vec![folder("a", "R"), folder("b", "R"), file("c", "R", 1), folder("d", "a")]).await;
        // Trùng tên file "c" hoặc folder "d" ở chỗ khác thì không sao
        Mock::given(method("PATCH")).and(path("/files/a")).and(body_json(json!({"name": "c"})))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "a", "name": "c", "mimeType": FOLDER_MIME, "parents": ["R"]})))
            .expect(1).mount(&server).await;
        assert_eq!(workspace.rename("a", " c ").await.unwrap().name, "c");
        assert_eq!(workspace.read(|data| Ok(data.index.path(data.index.get("d").unwrap())[1].name.clone())).unwrap(), "c");
        for (id, name, code) in [("a", "b", ErrorCode::NameTaken), ("a", " ", ErrorCode::BadRequest), ("x", "y", ErrorCode::NotFound)] {
            assert_eq!(workspace.rename(id, name).await.unwrap_err().code, code);
        }
        assert!(!workspace.is_working());
    }
}
