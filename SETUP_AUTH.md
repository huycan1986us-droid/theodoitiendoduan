# Hướng dẫn bật xác thực & phân quyền (Google Apps Script)

Mất khoảng **3 phút** để kích hoạt đăng nhập bằng mã PIN và phân quyền thực tế phía server cho 4 vai trò (`chutich`, `chuyenvien`, `ketoan`, `nhathau`).

## Bước 1: Dán mã `Code.gs`
1. Mở file Google Sheets đang đồng bộ dữ liệu dự án.
2. Vào **Tiện ích mở rộng → Apps Script**.
3. Xóa nội dung cũ trong `Code.gs`, dán toàn bộ nội dung file [`Code.gs`](./Code.gs) trong repo này vào và bấm **Lưu (Ctrl+S)**.

## Bước 2: Khởi tạo bảng `Users` & mã PIN
1. Trên thanh công cụ Apps Script, chọn hàm **`setupAuthSheet`** → bấm **Run (Chạy)**.
2. Cấp quyền Google nếu được hỏi.
3. Mở **Execution log (Nhật ký thực thi)** để xem **4 mã PIN 6 số ngẫu nhiên ban đầu** cho 4 vai trò:
   - `chutich` — Chủ tịch UBND phường (toàn quyền)
   - `chuyenvien` — Chuyên viên ĐTC / ĐC-XD (cập nhật dự án, 10 bước, báo vướng mắc; không xóa dự án / không sửa bút phê Chủ tịch)
   - `ketoan` — Kế toán / Tài chính phường (chỉ cập nhật giải ngân & chứng từ KBNN)
   - `nhathau` — Ban QLDA / Nhà thầu & TVGS (chỉ cập nhật `%` thi công & gửi kiến nghị vướng mắc)
4. Để đổi mã PIN bất kỳ lúc nào: thêm dòng gọi tạm `setUserPin('chutich', 'MA_PIN_MOI')` trong trình soạn thảo Apps Script rồi bấm **Run**, sau đó xóa dòng đó đi.

## Bước 3: Triển khai link `/exec` mới
1. Bấm **Triển khai → Tùy chọn triển khai mới → Ứng dụng web**:
   - **Thực thi dưới tư cách:** *Tôi*
   - **Người có quyền truy cập:** *Bất kỳ ai*
2. Sao chép link `/exec` mới.
3. Mở web app → nhấn nút trạng thái đồng bộ ở góc trên → dán link `/exec` mới → **Lưu & Kết nối ngay** (hoặc cập nhật `defaultSyncUrl` trong [`data.js`](./data.js) và push lên GitHub).
4. **Quan trọng:** Vào **Triển khai → Quản lý phiên triển khai** → **Lưu trữ / Xóa** bản triển khai cũ để vô hiệu hóa link `/exec` công khai trước đây.

## Lưu ý bảo mật
- Không ghi mã PIN vào `data.js`, `app.js` hay bất kỳ file nào trên GitHub.
- Phiên đăng nhập tự động hết hạn sau **12 giờ** và lưu trong `sessionStorage` của trình duyệt (đóng tab sẽ tự đăng xuất).
- Ngay khi `Code.gs` mới được triển khai, web app sẽ tự động chuyển sang chế độ bắt buộc đăng nhập và khóa/ẩn các nút không đúng quyền vai trò.
