# Hướng dẫn chạy Local (Windows SQL Server Express) & Triển khai Vercel

## 1. Chạy và kiểm thử với SQL Server Express trên máy Windows

Database của bạn là **`quanlytaisandoanhnghiep`** đang chạy local bằng SQL Server Express.

### Cách A (Khuyên dùng - tương thích cả Local & Vercel): Bật SQL Server Authentication + TCP/IP
1. Mở **SQL Server Management Studio (SSMS)** → chuột phải vào Server → **Properties** → tab **Security** → chọn **SQL Server and Windows Authentication mode** → **OK** → Restart dịch vụ SQL Server (`MSSQL$SQLEXPRESS`).
2. Mở **Security → Logins** → kích hoạt tài khoản `sa` (hoặc tạo user riêng có quyền `db_owner` trên `quanlytaisandoanhnghiep`).
3. Mở **SQL Server Configuration Manager** → **SQL Server Network Configuration** → **Protocols for SQLEXPRESS** → bật **TCP/IP (Enabled)** → tab **IP Addresses** → đặt `TCP Port = 1433` (trong mục `IPAll`) → Restart SQL Server.
4. Tạo file `.env` ở thư mục gốc dự án (copy từ `.env.example`):
   ```env
   DB_AUTH_MODE=sql
   DB_SERVER=localhost
   DB_PORT=1433
   DB_NAME=quanlytaisandoanhnghiep
   DB_USER=sa
   DB_PASSWORD=<mật_khẩu_của_bạn>
   DB_ENCRYPT=false
   DB_TRUST_SERVER_CERTIFICATE=true
   ```
5. Cài đặt và chạy:
   ```bash
   npm install
   npm run dev
   ```
   Truy cập `http://localhost:3000`.

### Cách B: Giữ nguyên Windows Authentication khi test trên Windows
Nếu bạn chỉ test nội bộ trên Windows mà chưa muốn bật SQL Login:
1. Cài thêm driver Windows local (chỉ dùng trên Windows, **không** dùng khi deploy Vercel):
   `npm install msnodesqlv8 --no-save`
2. Đặt trong `.env`:
   ```env
   DB_AUTH_MODE=windows
   DB_SERVER=localhost
   DB_INSTANCE=SQLEXPRESS
   DB_NAME=quanlytaisandoanhnghiep
   ```

> **Lưu ý về mật khẩu đăng nhập ban đầu:**
> Khi bạn đăng nhập bằng các tài khoản đã có sẵn trong bảng `Users`, hệ thống hỗ trợ kiểm tra cả mật khẩu đã hash `bcrypt` lẫn mật khẩu cũ đang có sẵn trong database, sau đó tự động nâng cấp lên chuẩn `bcrypt` an toàn khi đăng nhập thành công mà không làm mất dữ liệu tài khoản.

---

## 2. Phương án đưa SQL Server lên Online để deploy Vercel (giữ nguyên 100% dữ liệu)

**Quan trọng:** `localhost` / `.\SQLEXPRESS` trên máy cá nhân **không thể** truy cập được từ Vercel Serverless Functions. Để chạy online trên Vercel, bạn cần đưa database `quanlytaisandoanhnghiep` lên một máy chủ SQL Server có địa chỉ công khai:

### Lựa chọn hạ tầng phù hợp:
1. **Azure SQL Database** (chi phí thấp/serverless, tích hợp sẵn TLS):
   - Trong SSMS: Chuột phải `quanlytaisandoanhnghiep` → **Tasks → Deploy Database to Microsoft Azure SQL Database** (hoặc **Export Data-tier Application (.bacpac)** rồi Import lên Azure SQL).
   - Giữ nguyên 100% bảng, khóa ngoại, dữ liệu.
   - Mở Firewall Azure SQL cho phép kết nối tới cổng `1433` và bật `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false`.
2. **VPS Windows/Linux chạy SQL Server** (hoặc **Amazon RDS for SQL Server**):
   - Trong SSMS: Chuột phải `quanlytaisandoanhnghiep` → **Tasks → Back Up...** (`.bak`) → Copy file `.bak` lên VPS và **Restore Database** (giữ nguyên toàn bộ dữ liệu).
   - Mở cổng `1433` với SSL/TLS và giới hạn IP nếu cần.

---

## 3. Deploy lên Vercel

Dự án đã được cấu hình sẵn `vercel.json` và `api/index.ts` (Express Serverless Handler).

1. Đẩy mã nguồn lên GitHub/GitLab/Bitbucket (không commit file `.env`).
2. Import dự án vào **Vercel**.
3. Trong **Project Settings → Environment Variables**, thêm các biến sau (trỏ tới SQL Server Online):
   - `DB_AUTH_MODE` = `sql`
   - `DB_SERVER` = `<domain-hoặc-ip-sql-server-online>`
   - `DB_PORT` = `1433`
   - `DB_NAME` = `quanlytaisandoanhnghiep`
   - `DB_USER` = `<sql_username>`
   - `DB_PASSWORD` = `<sql_password>`
   - `DB_ENCRYPT` = `true`
   - `DB_TRUST_SERVER_CERTIFICATE` = `false` (đặt `true` nếu dùng self-signed cert trên VPS)
   - `JWT_SECRET` = `<chuỗi-bí-mật-ngẫu-nhiên-tối-thiểu-32-ký-tự>`
4. Nhấn **Deploy**. Vercel sẽ build Vite (`dist/`) và tự động triển khai toàn bộ API tại `/api/*`.
