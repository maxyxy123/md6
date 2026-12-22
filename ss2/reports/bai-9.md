# Bài 9

Phạm vi: điều phối viên xem toàn bộ đơn, tài xế online/rảnh, phân công; tài xế cập nhật tiến độ đơn được giao; khách chỉ xem đơn của mình. BLOCKED biểu thị đơn bị tắc. Chọn phạm vi này để demo can thiệp và phân quyền, chưa bao gồm GPS hay tối ưu tuyến đường.

```mermaid
flowchart LR
 C[Customer] --> G[Dispatch Gateway]
 D[Driver] --> G
 O[Dispatcher] --> G
 G --> A[JWT handshake]
 G --> S[Dispatch Service]
 S --> M[In-memory state]
 G --> R[Authorized rooms]
 R --> C
 R --> D
 R --> O
```

| Event | Chiều | Payload | Người nhận |
|---|---|---|---|
| dispatch:snapshot | S→C | orders:Order[], drivers?:[string,boolean][] | Socket kết nối, lọc theo quyền |
| dispatch:assign | C→S | orderId:string, driverId:string | Server, dispatcher only |
| driver:status | C→S | orderId:string, status:string | Server, assigned driver |
| driver:availability | C→S | boolean | Server, driver only |
| order:updated | S→C | Order | Chủ đơn, tài xế được giao, điều phối |
| driver:presence | S→C | id:string, online:boolean, available:boolean | Điều phối |

Order: id:string, customer:string, driver:string|null, status: WAITING/ASSIGNED/DELIVERING/BLOCKED/DONE.

Demo 3 tab c1, d1, op. Connect dispatch. d1 emit driver:availability true. op emit dispatch:assign {"orderId":"A","driverId":"d1"}. d1 emit driver:status {"orderId":"A","status":"DELIVERING"}, rồi BLOCKED. Mở c2 kiểm tra không nhận A. Ngắt d1 kiểm tra presence offline. Test no token phải báo Unauthorized.

Demo local dùng token cấp từ endpoint công khai trên localhost, không triển khai endpoint này ra Internet. Chưa có DB, kiểm thử tải hay xác minh thực tế.
