# Bài 9
## Phạm vi
Tổng quan qua đêm, đơn lỗi, tồn kho thấp, đóng sự cố đã kiểm tra. Chọn vì dễ tổng hợp và có thao tác ghi rõ ràng.
## Kiến trúc
```mermaid
flowchart TD
 U[Người vận hành] --> A[agent.ts]
 T[tools.ts] --> A
 A --> S[service.ts]
 S --> D[Dữ liệu giả lập]
 S --> C[Yêu cầu xác nhận]
 U -->|Xác nhận token qua giao diện tin cậy| S
```
| Tool | Mục đích | Input | Output |
|---|---|---|---|
| summary | Tổng hợp | {} | Số đơn, lỗi, tồn thấp, sự cố mở |
| failed_orders | Đọc | {} | Danh sách mã đơn |
| stock_alerts | Đọc | {} | Danh sách SKU |
| resolve | Đề xuất ghi | id string | Token xác nhận; chỉ confirm mới đổi trạng thái |

Token gắn người dùng, hết hạn sau 5 phút, dùng một lần. Hàm confirm phải được gọi từ UI xác thực, không đăng ký cho model. Tối đa 8 bước điều phối. Demo: tổng quan bất thường; danh sách đơn lỗi và tồn kho; xử lý I1; thêm input rỗng và vô nghĩa. Dữ liệu in-memory, không có API thật; điều phối theo từ khóa.
