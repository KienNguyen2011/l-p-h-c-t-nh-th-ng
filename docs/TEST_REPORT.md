# Báo cáo kiểm thử K12

**09/12/2026.** Môi trường: nhánh feature; không ghi Production.

| Kiểm tra | Kết quả |
| --- | --- |
| Schema V1/V2 PGlite | Đạt trước thay đổi; giữ khảo sát V1 |
| Migration username PGlite | Đạt: trigger liên kết, username trùng, đổi lần đầu, RLS, session, reset, không mất khảo sát/Admin |
| API mock | 12/12 đạt: quyền Admin, create/reset, mật khẩu cũ, tiến độ |
| Build và lint | Đạt sau thay đổi username |
| Playwright toàn bộ UI | 12/12 kịch bản báo đạt trên Chrome khi chạy một worker, gồm khảo sát V1, Admin và V2; trình chạy trong sandbox còn treo khi đóng web server, chưa có exit code sạch |
| Docker laptop | CLI có; daemon không phản hồi ở npipe docker_engine |
| Supabase Auth/PostgREST thật | [Workflow #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) đạt: schema V1 + ba migration, GoTrue Auth, Function, hai học sinh giả, đổi/cấp lại mật khẩu, RLS và bảo toàn khảo sát. Workflow #1/#2 từng lỗi vì app_metadata đến sau INSERT; migration nonce đã khắc phục. |
| Vercel Dev/Preview Function thật | Chưa kiểm thử end to end; Preview không được dùng khóa Production |
| Học liệu A3 draft | 10 đáp án và 4 bài tập đạt kiểm tra điều kiện/giá trị biên độc lập; 10 câu q1–q10 đã nghỉ hưu do lộ đáp án trong Git công khai, chưa duyệt xuất bản |
| Học liệu A1 draft | 8 câu trắc nghiệm và 3 bài tập/lời giải đạt script kiểm chứng độc lập; giữ local ngoài Git, chờ giáo viên duyệt |
| V3 schema PGlite | Đạt: bản nháp bị ẩn, đáp án riêng, chấm điểm tại database, nộp lặp bất biến, RLS A/B, flashcard và lịch sử lỗi sai |
| V3 giao diện học sinh | Playwright với Vite server tách riêng: 13/13 bài đạt, gồm màn 320px, bài giảng KaTeX, flashcard, bài tập và trắc nghiệm; lời giải chỉ xuất hiện sau khi nộp |
| V3 Supabase Local thực | [Workflow đầu tiên](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48245951583) và [workflow bài tập](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48289394238) đạt: GoTrue/PostgREST, duyệt học liệu, đáp án riêng, bài giao, chấm điểm, nộp/chấm tự luận và RLS A/B. |
| V3 bài tập tự luận PGlite | Đạt: chỉ thấy đề đã duyệt, lời giải sau nộp, nộp lặp giữ bài cũ, cô lập A/B, Admin chấm tay, học sinh không tự sửa điểm |
| CMS duyệt nội dung | Playwright đạt: sửa đề/đáp án/lời giải khóa nút duyệt; phải lưu bản nháp mới và xác nhận kiểm chứng lại cho cả trắc nghiệm lẫn tự luận |
| Tiến độ học sinh | Playwright đạt: kết quả bài em nộp hiện riêng với buổi học do giáo viên ghi; 3/4 câu đúng và điểm gần nhất hiển thị từ dữ liệu giả, không tự tính phút học |
| Học liệu S1 draft | 10 đáp án trắc nghiệm và 3 bài tập/lời giải đạt script tính lại tần số, phần trăm, góc quạt, biên nhóm; giữ local ngoài Git, chờ giáo viên duyệt |
| Học liệu S2 draft | 10 đáp án trắc nghiệm và 3 bài tập/lời giải đạt script liệt kê không gian mẫu, kiểm tra đồng khả năng, kết quả có thứ tự và biến cố hợp; giữ local ngoài Git, chờ giáo viên duyệt |

Các phép thử tích hợp được triển khai trong tests/local-supabase.test.ts và workflow .github/workflows/k12-local-integration.yml với dữ liệu giả. Cổng Production gồm kết quả CI xanh, backup/restore, kiểm tra cấu hình, phê duyệt migration và deploy riêng. Xem [hướng dẫn](./USERNAME_AUTH_AND_DEPLOYMENT.md).
