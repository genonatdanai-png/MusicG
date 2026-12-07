# YT-MP3 Player (Offline + Battery Saver + Cross-Platform)

แอปเล่นเพลง MP3 ที่ดึงเพลงจาก YouTube พร้อมข้อมูลเพลง ปกอัลบั้ม เล่นออฟไลน์ได้ 100% (PWA + IndexedDB) และมีโหมดประหยัดแบต รองรับทั้ง **iOS, Android และ Windows**

---

## วิธีเอาขึ้น Cloud ออนไลน์ 24 ชม. (ผ่าน GitHub + Render)

### ขั้นที่ 1: สร้าง Repository บน GitHub
1. เข้าไปที่ https://github.com/new
2. ตั้งชื่อโปรเจกต์ เช่น `yt-mp3-player` (เลือก Private หรือ Public ก็ได้) แล้วกด **Create repository**
3. คัดลอกลิงก์ Repo (เช่น `https://github.com/YOUR_USERNAME/yt-mp3-player.git`)

### ขั้นที่ 2: อัปโหลดโค้ดขึ้น GitHub
เปิด PowerShell ในโฟลเดอร์โปรเจกต์ แล้วรันคำสั่งนี้ (เปลี่ยนลิงก์เป็นของตัวเอง):
```powershell
cd C:\Users\OWNER\.gemini\antigravity\scratch\yt-mp3-player
git remote add origin https://github.com/YOUR_USERNAME/yt-mp3-player.git
git branch -M main
git push -u origin main
```

### ขั้นที่ 3: Deploy ขึ้น Render (ฟรี + ได้ HTTPS อัตโนมัติ)
1. สมัคร/เข้าสู่ระบบที่ https://render.com ด้วยบัญชี GitHub
2. กด **New +** → เลือก **Blueprint** (หรือ **Web Service**)
3. เลือก Repository `yt-mp3-player` ที่เพิ่งอัปขึ้นไป
4. Render จะอ่านไฟล์ `render.yaml` และ `Dockerfile` ให้อัตโนมัติ → กด **Deploy**
5. รอประมาณ 2–3 นาที จะได้ลิงก์ออนไลน์แบบ HTTPS เช่น `https://yt-mp3-player.onrender.com`

*(หรือถ้าใช้ **Railway**: เข้า https://railway.app → New Project → Deploy from GitHub Repo → เลือก `yt-mp3-player` ก็จะ Build จาก `Dockerfile` ให้อัตโนมัติเช่นกัน)*

---

## วิธีติดตั้งเป็นแอป (PWA) หลังได้ลิงก์ HTTPS
- **iOS (iPhone / iPad)**: เปิดลิงก์ใน Safari → กดปุ่ม **Share** → เลือก **Add to Home Screen**
- **Android**: เปิดลิงก์ใน Chrome → กดปุ่ม **ติดตั้งแอปลงเครื่อง (PWA)** ในแอป หรือเมนู `⋮` → **Install app**
- **Windows / macOS**: เปิดลิงก์ใน Chrome / Edge → กดปุ่ม **ติดตั้งแอปลงเครื่อง (PWA)**

> **ทิปสำหรับ Free Tier**: เซิร์ฟเวอร์ฟรีของ Render จะพักเครื่องเมื่อไม่มีคนเข้า 15 นาทีและล้างไฟล์ชั่วคราวบนเซิร์ฟเวอร์ แต่เพลงที่คุณกด **เก็บออฟไลน์** ไว้ในแอปจะถูกเก็บอยู่ในเครื่อง (IndexedDB) บน iOS / Android / Windows ของคุณ ทำให้ยังเปิดฟังออฟไลน์ได้ตลอดเวลา!
