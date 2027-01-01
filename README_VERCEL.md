# Hướng dẫn đưa Web Duyệt Bài lên Vercel (5 phút)

Thư mục `vercel_viewer/` chỉ chứa **2 tab hiển thị sạch sẽ** (**Bảng Duyệt Bài** và **Sổ Thu Phí & Ghi Chú**), không có bất kỳ mục cài đặt nào — dữ liệu sẽ tự động được phần mềm `group_mod_qt.py` trên máy bạn đẩy lên!

## Bước 1: Đẩy thư mục `vercel_viewer` lên Vercel
- **Cách dễ nhất (GitHub):** Tạo 1 repo mới trên GitHub, đẩy toàn bộ file trong `d:\shin\groups\vercel_viewer\` lên → vào [vercel.com](https://vercel.com) → **Add New Project** → chọn repo đó → bấm **Deploy**.
- **Hoặc dùng Vercel CLI:**
  ```powershell
  npm i -g vercel
  cd d:\shin\groups\vercel_viewer
  vercel --prod
  ```

## Bước 2: Gắn tên miền có sẵn của bạn
1. Trong Project trên Vercel → vào **Settings → Domains**.
2. Nhập tên miền của bạn (vd: `duyetbai.tenmiencuaban.com`) → bấm **Add** và trỏ bản ghi DNS (CNAME/A) theo hướng dẫn trên màn hình Vercel.

## Bước 3: Bật lưu trữ miễn phí (để không mất dữ liệu khi Vercel ngủ)
1. Trong Project trên Vercel → vào tab **Storage** → **Create Database** → chọn **Upstash Redis** (gói miễn phí) → bấm **Connect** vào project.
   *(Vercel sẽ tự thêm sẵn biến `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` cho bạn.)*
2. Vào **Settings → Environment Variables**, thêm 1 biến:
   - Key: `SYNC_SECRET`
   - Value: đặt 1 mật khẩu bí mật bất kỳ (vd: `matkhau123456`)
3. Vào **Deployments** → bấm **Redeploy** 1 lần để nhận biến môi trường mới.

## Bước 4: Gắn vào phần mềm PyQt5 (`group_mod_qt.py`)
1. Mở phần mềm → sang tab **Muse & Hồ Sơ Chrome** → kéo xuống mục **4. Đồng Bộ Kết Quả Lên Web Vercel**.
2. Dán:
   - **Link Web Vercel:** `https://tenmiencuaban.com`
   - **Mã bảo mật (`SYNC_SECRET`):** `matkhau123456`
   - Tick bật **Tự động đẩy kết quả lên Web Vercel**.
3. Bấm **Lưu Toàn Bộ Cấu Hình**.

Từ lúc này, mỗi khi phần mềm quét xong từng nhóm, lưu Note hay bấm Duyệt/Từ chối bài, kết quả + ảnh chụp bài đăng sẽ **tự động hiện ngay trên tên miền Vercel của bạn** (web tự làm mới mỗi 15 giây)!
