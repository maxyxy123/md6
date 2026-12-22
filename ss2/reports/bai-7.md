# Bài 7

| Event | Chiều | Payload |
|---|---|---|
| chat:open | C→S | customer: string (agent), null (customer) |
| chat:send | C→S | sessionId:string, id:string, text:string |
| chat:typing | C→S | sessionId:string |
| chat:seen | C→S | sessionId:string, id:string |
| chat:leave / chat:close | C→S | sessionId:string |
| chat:state | S→C | id:string, agent?:string |
| chat:message | S→C | id:string, sender:string, text:string |
| chat:typing | S→C | sender:string, active:boolean |
| chat:seen | S→C | id:string, by:string |
| chat:waiting / chat:closed | S→C | id:string |

Mỗi khách có một phiên mở, mọi thiết bị được phép join cùng room. Server lưu phiên và lịch sử trong Map, dedup theo sender + message ID. Client nhận broadcast duy nhất, ack chỉ xác nhận. Giới hạn 2000 ký tự và trim. Dispatcher đóng vai CSKH trong demo.

Mở → chờ → nhân viên join → gửi/nhận → seen khi tab hiển thị → nhân viên rời (nếu không còn socket nhân viên) → chờ → đóng.

Mục tiêu dưới 1 giây cần đo thực tế. Dữ liệu chỉ trong RAM, chưa có DB, phân trang lịch sử hay cơ chế khôi phục tin đã xem bền vững.
