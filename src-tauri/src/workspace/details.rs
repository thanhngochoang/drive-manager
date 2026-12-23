//! Thông tin chi tiết của một mục, hỏi Drive khi người dùng mở xem.
use super::Workspace;
use crate::{
    dto::ItemDetails,
    error::{AppError, ErrorCode, Result},
};

impl Workspace {
    pub async fn details(&self, id: &str) -> Result<ItemDetails> {
        self.read(|data| {
            let known = data.index.get(id).map(drop);
            known.ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy mục"))
        })?;
        let found = self.client()?.details(id).await?;
        let (image, video) = (found.image_media_metadata, found.video_media_metadata);
        // Drive để 0 khi chưa xử lý xong video
        let known = |value: u64| (value > 0).then_some(value);
        Ok(ItemDetails {
            created_time: found.created_time,
            last_editor: found.last_modifying_user.map(|user| user.display_name).filter(|name| !name.is_empty()),
            description: found.description.filter(|text| !text.trim().is_empty()),
            md5: found.md5_checksum,
            width: known(image.width.max(video.width)),
            height: known(image.height.max(video.height)),
            duration_ms: known(video.duration_millis),
        })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, ResponseTemplate};

    use super::*;
    use crate::{analysis::testing::*, workspace::testing::scanned};

    #[tokio::test]
    async fn reads_media_details_and_drops_unknown_values() {
        let (server, workspace, _dir) = scanned(vec![file("v", "R", 9), file("d", "R", 9)]).await;
        let answer = |body| ResponseTemplate::new(200).set_body_json(body);
        Mock::given(path("/files/v")).respond_with(answer(json!({
            "createdTime": "2024-01-02T03:04:05Z", "md5Checksum": "abc", "description": " ",
            "lastModifyingUser": {"displayName": "An"},
            "videoMediaMetadata": {"width": 3840, "height": 2160, "durationMillis": "120500"}
        }))).mount(&server).await;
        Mock::given(path("/files/d")).respond_with(answer(json!({"videoMediaMetadata": {"width": 0}}))).mount(&server).await;
        let video = workspace.details("v").await.unwrap();
        assert_eq!((video.width, video.height, video.duration_ms), (Some(3840), Some(2160), Some(120_500)));
        assert_eq!((video.last_editor.as_deref(), video.description), (Some("An"), None));
        assert_eq!(workspace.details("d").await.unwrap(), ItemDetails::default());
        assert_eq!(workspace.details("root").await.unwrap_err().code, ErrorCode::NotFound);
    }
}
