//! Nhận ra thao tác vuốt ngang hai ngón từ các sự kiện cuộn của touchpad, và đo xem đã kéo được bao xa.
use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Phase {
    Began,
    Changed,
    Ended,
    /// Bị huỷ, đang trôi theo quán tính, hoặc là bánh xe chuột
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Direction {
    Back,
    Forward,
}

/// Gửi cho giao diện để vẽ mũi tên theo ngón tay.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(tag = "phase", rename_all = "camelCase")]
pub enum Step {
    /// `progress` từ 0 đến 1; bằng 1 thì nhả tay sẽ chuyển trang
    Move { direction: Direction, progress: f64 },
    /// Đã nhả tay; `completed` là đã kéo hết
    End { direction: Direction, completed: bool },
}

/// Quãng kéo để chuyển trang, tính bằng điểm màn hình.
const DISTANCE: f64 = 120.0;
/// Đi được chừng này mới quyết định là vuốt ngang hay cuộn dọc.
const DECIDE: f64 = 10.0;
/// Phải ngang hơn dọc chừng này lần, để cuộn chéo không bị hiểu nhầm.
const STRAIGHT: f64 = 2.0;

#[derive(Debug, Clone, Copy, Default)]
pub enum Swipe {
    #[default]
    Idle,
    Deciding {
        across: f64,
        down: f64,
    },
    Pulling {
        direction: Direction,
        pulled: f64,
    },
}

impl Swipe {
    pub fn track(&mut self, phase: Phase, x: f64, y: f64) -> Option<Step> {
        match phase {
            Phase::Began => {
                *self = Self::Deciding { across: 0.0, down: 0.0 };
                self.pull(x, y)
            }
            Phase::Changed => self.pull(x, y),
            Phase::Ended => {
                self.pull(x, y);
                self.finish(true)
            }
            Phase::Other => self.finish(false),
        }
    }

    fn pull(&mut self, x: f64, y: f64) -> Option<Step> {
        match self {
            Self::Idle => return None,
            Self::Deciding { across, down } => {
                (*across, *down) = (*across + x, *down + y);
                if across.abs().max(down.abs()) < DECIDE {
                    return None;
                }
                if across.abs() <= down.abs() * STRAIGHT {
                    // Là cuộn dọc, bỏ qua cho đến lần chạm sau
                    *self = Self::Idle;
                    return None;
                }
                let direction = if *across > 0.0 { Direction::Back } else { Direction::Forward };
                *self = Self::Pulling { direction, pulled: across.abs().min(DISTANCE) };
            }
            Self::Pulling { direction, pulled } => {
                let toward = if *direction == Direction::Back { x } else { -x };
                // Không cộng dồn phần kéo quá, để kéo ngược lại là thấy thu về ngay
                *pulled = (*pulled + toward).clamp(0.0, DISTANCE);
            }
        }
        let Self::Pulling { direction, pulled } = *self else { return None };
        Some(Step::Move { direction, progress: pulled / DISTANCE })
    }

    fn finish(&mut self, lifted: bool) -> Option<Step> {
        let Self::Pulling { direction, pulled } = std::mem::take(self) else { return None };
        Some(Step::End { direction, completed: lifted && pulled >= DISTANCE })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn swipe(moves: &[(f64, f64)]) -> (Vec<Option<Step>>, Option<Step>) {
        let mut swipe = Swipe::default();
        assert_eq!(swipe.track(Phase::Began, 0.0, 0.0), None);
        let steps = moves.iter().map(|(x, y)| swipe.track(Phase::Changed, *x, *y)).collect();
        (steps, swipe.track(Phase::Ended, 0.0, 0.0))
    }

    fn end(direction: Direction, completed: bool) -> Option<Step> {
        Some(Step::End { direction, completed })
    }

    #[test]
    fn follows_the_fingers_and_completes_only_when_fully_pulled() {
        let (steps, last) = swipe(&[(4.0, 0.0), (56.0, 3.0), (90.0, -2.0)]);
        assert_eq!(steps, [None, Some(Step::Move { direction: Direction::Back, progress: 0.5 }), Some(Step::Move { direction: Direction::Back, progress: 1.0 })]);
        assert_eq!(last, end(Direction::Back, true));
        assert_eq!(swipe(&[(-150.0, 5.0)]).1, end(Direction::Forward, true));
        assert_eq!(swipe(&[(60.0, 0.0)]).1, end(Direction::Back, false));
    }

    #[test]
    fn pulling_back_cancels_without_changing_side() {
        // Kéo quá xa rồi kéo ngược lại một chút là đủ để huỷ
        assert_eq!(swipe(&[(400.0, 0.0), (-20.0, 0.0)]).1, end(Direction::Back, false));
        let (steps, last) = swipe(&[(60.0, 0.0), (-300.0, 0.0)]);
        assert_eq!((steps[1], last), (Some(Step::Move { direction: Direction::Back, progress: 0.0 }), end(Direction::Back, false)));
    }

    #[test]
    fn ignores_vertical_scrolling_momentum_and_wheels() {
        // Đã là cuộn dọc thì đoạn sau có ngang cũng không tính
        assert_eq!(swipe(&[(3.0, 40.0), (300.0, 0.0)]), (vec![None, None], None));
        assert_eq!(swipe(&[(80.0, 70.0)]).1, None);
        let mut swipe = Swipe::default();
        assert_eq!(swipe.track(Phase::Other, 500.0, 0.0), None);
        assert_eq!(swipe.track(Phase::Ended, 500.0, 0.0), None);
        // Hệ thống huỷ giữa chừng thì mũi tên phải biến mất, không chuyển trang
        swipe.track(Phase::Began, 150.0, 0.0);
        assert_eq!(swipe.track(Phase::Other, 0.0, 0.0), end(Direction::Back, false));
    }

    #[test]
    fn is_sent_in_the_shape_the_interface_expects() {
        let json = serde_json::to_value(Step::Move { direction: Direction::Back, progress: 0.5 }).unwrap();
        assert_eq!(json, serde_json::json!({"phase": "move", "direction": "back", "progress": 0.5}));
    }
}
