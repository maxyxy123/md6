# Bài 7
## I/O
Input: orderId (string), địa chỉ mới (string), userId (string lấy từ phiên xác thực, không lấy từ model). Dữ liệu đọc: owner, status, province, address (string), changes (number). Output: thông báo thành công hoặc lý do từ chối; chỉ thành công mới sửa địa chỉ và tăng changes.
## Giải pháp
Hai tool: getOrder (đọc đơn thuộc user), changeAddress (ghi, kiểm tra lại toàn bộ điều kiện). Demo gọi hàm trực tiếp với user giả lập.
## Luồng
1. Tìm đơn theo ID và chủ sở hữu; không có thì từ chối.
2. Nếu không ở CHO_XAC_NHAN hoặc DANG_CHUAN_BI, hướng dẫn tổng đài.
3. Nếu đã đổi một lần, từ chối.
4. Trim địa chỉ; rỗng hoặc thiếu tỉnh thì yêu cầu nhập lại.
5. Khác tỉnh: hướng dẫn huỷ và đặt lại.
6. Cập nhật địa chỉ và số lần đổi; xác nhận thành công.

Demo chỉ hỗ trợ danh sách tỉnh mẫu. Production cần danh mục địa giới đầy đủ và cập nhật nguyên tử trong transaction để tránh hai yêu cầu đồng thời.
