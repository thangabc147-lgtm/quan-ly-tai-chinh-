// Build app Flutter thành bản web và chép vào backend/public để Express phục vụ.
// Chạy: npm run build:web   (cần cài Flutter SDK trên máy)
// Chạy lại lệnh này mỗi khi sửa code app trước khi commit + deploy.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectDir = path.join(__dirname, '..', '..');
const publicDir = path.join(__dirname, '..', 'public');

// Flutter trên Windows lỗi khi đường dẫn có ký tự tiếng Việt (vd "E:\Thắng Trần").
// Khi đó tạm ánh xạ thư mục dự án sang một ổ ảo (subst) không dấu để build.
function withAsciiPath(fn) {
  const needsSubst = process.platform === 'win32' && /[^\x00-\x7f]/.test(projectDir);
  if (!needsSubst) return fn(projectDir);

  const used = new Set(execSync('subst', { encoding: 'utf8' }).match(/^[A-Z]:/gm) || []);
  const letter = ['W:', 'X:', 'Y:', 'Z:', 'V:', 'U:']
    .find((d) => !used.has(d) && !fs.existsSync(`${d}\\`));
  if (!letter) throw new Error('Không còn ổ ảo trống để build (W:-Z:)');

  execSync(`subst ${letter} "${projectDir}"`);
  try {
    return fn(`${letter}\\`);
  } finally {
    execSync(`subst ${letter} /D`);
  }
}

withAsciiPath((root) => {
  const mobileDir = path.join(root, 'mobile');
  console.log(`> flutter build web --release   (trong ${mobileDir})`);
  execSync('flutter build web --release', { cwd: mobileDir, stdio: 'inherit', shell: true });

  fs.rmSync(publicDir, { recursive: true, force: true });
  const buildDir = path.join(mobileDir, 'build', 'web');
  // Bỏ thư mục canvaskit (~30 MB): bản release tải CanvasKit từ CDN của Google (gstatic.com)
  fs.cpSync(buildDir, publicDir, {
    recursive: true,
    filter: (src) => path.relative(buildDir, src).split(path.sep)[0] !== 'canvaskit',
  });
});

const count = fs.readdirSync(publicDir, { recursive: true }).length;
console.log(`Đã chép ${count} file vào backend/public`);
