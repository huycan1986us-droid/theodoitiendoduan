/**
 * Google Apps Script backend for Hệ thống Theo dõi Dự án & Giải ngân Đầu tư công
 * — UBND Phường Quy Nhơn Đông
 *
 * Tính năng:
 * - Lưu dữ liệu JSON dự án vào sheet `Data` (tự động chia dòng để tránh giới hạn 50.000 ký tự/ô)
 * - Xác thực bằng mã PIN (băm SHA-256 + muối PIN_SALT lưu trong Script Properties)
 * - Phiên đăng nhập token lưu dạng hash trong sheet `Sessions` (tự hết hạn sau 12 giờ)
 * - Phân quyền thực tế phía server cho 4 vai trò: chutich, chuyenvien, ketoan, nhathau
 * - LockService chống ghi đè đồng thời
 *
 * CÀI ĐẶT NHANH:
 * 1. Mở Google Sheets -> Tiện ích mở rộng -> Apps Script -> dán toàn bộ file này vào Code.gs -> Lưu.
 * 2. Chọn hàm `setupAuthSheet` -> bấm Run (Chạy) -> cấp quyền -> xem Execution log để lấy 4 mã PIN ngẫu nhiên ban đầu.
 * 3. Đổi PIN bất kỳ lúc nào bằng hàm `setUserPin('chutich', 'PIN_MOI')`.
 * 4. Triển khai -> Tùy chọn triển khai mới -> Ứng dụng web (Thực thi: Tôi; Quyền truy cập: Bất kỳ ai).
 * 5. Copy link /exec mới dán vào ứng dụng web (và xóa/lưu trữ bản triển khai cũ nếu có).
 */

var SHEET_DATA = 'Data';
var SHEET_USERS = 'Users';
var SHEET_SESSIONS = 'Sessions';
var CHUNK_SIZE = 45000;
var SESSION_TTL_HOURS = 12;

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function getSalt_() {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('PIN_SALT');
  if (!salt) {
    salt = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('PIN_SALT', salt);
  }
  return salt;
}

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    input,
    Utilities.Charset.UTF_8
  );
  return bytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function hashPin_(pin) {
  return sha256Hex_(getSalt_() + ':pin:' + String(pin || '').trim());
}

function hashToken_(token) {
  return sha256Hex_(getSalt_() + ':tok:' + String(token || '').trim());
}

function generatePin6_() {
  var chars = '0123456789';
  var out = '';
  for (var i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Chạy 1 lần duy nhất từ trình soạn thảo Apps Script để khởi tạo cấu trúc bảng.
 * Sẽ tạo 4 tài khoản mẫu với mã PIN ngẫu nhiên (chỉ in ra Execution log).
 */
function setupAuthSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  getSalt_();
  getOrCreateSheet_(ss, SHEET_DATA, ['chunk', 'meta']);
  var usersSheet = getOrCreateSheet_(ss, SHEET_USERS, [
    'pin_hash',
    'role',
    'name',
    'active',
    'updated_at'
  ]);
  var sessSheet = getOrCreateSheet_(ss, SHEET_SESSIONS, [
    'token_hash',
    'role',
    'name',
    'expires_at'
  ]);
  try {
    sessSheet.hideSheet();
  } catch (e) {}

  if (usersSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaults = [
      { role: 'chutich', name: 'Chủ tịch UBND phường' },
      { role: 'chuyenvien', name: 'Chuyên viên ĐTC / ĐC-XD' },
      { role: 'ketoan', name: 'Kế toán / Tài chính phường' },
      { role: 'nhathau', name: 'Ban QLDA / Nhà thầu & TVGS' }
    ];
    Logger.log('=== MÃ PIN KHỞI TẠO (chỉ hiện 1 lần — hãy lưu lại và đổi sau khi dùng) ===');
    var rows = defaults.map(function (u) {
      var pin = generatePin6_();
      Logger.log(u.role + ' (' + u.name + '): ' + pin);
      return [hashPin_(pin), u.role, u.name, true, now];
    });
    usersSheet.getRange(2, 1, rows.length, 5).setValues(rows);
  } else {
    Logger.log('Sheet Users đã có dữ liệu — giữ nguyên PIN hiện tại.');
  }
}

/**
 * Đổi mã PIN cho một vai trò từ trình soạn thảo Apps Script.
 * Ví dụ: setUserPin('chutich', '246810')
 */
function setUserPin(role, newPin) {
  if (!role || !newPin || String(newPin).trim().length < 4) {
    throw new Error('Cần truyền role và newPin (tối thiểu 4 ký tự).');
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_USERS);
  if (!sheet) throw new Error('Chưa chạy setupAuthSheet().');
  var values = sheet.getDataRange().getValues();
  var now = new Date().toISOString();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]).trim() === String(role).trim()) {
      sheet.getRange(i + 1, 1).setValue(hashPin_(newPin));
      sheet.getRange(i + 1, 5).setValue(now);
      Logger.log('Đã cập nhật PIN cho vai trò: ' + role);
      return;
    }
  }
  throw new Error('Không tìm thấy vai trò: ' + role);
}

function readData_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet_(ss, SHEET_DATA, ['chunk', 'meta']);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { data: null, updatedAt: '' };
  }
  var updatedAt = String(sheet.getRange(2, 2).getValue() || '');
  var chunks = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var raw = chunks
    .map(function (r) {
      return String(r[0] || '');
    })
    .join('');
  if (!raw) return { data: null, updatedAt: updatedAt };
  try {
    return { data: JSON.parse(raw), updatedAt: updatedAt };
  } catch (e) {
    return { data: null, updatedAt: updatedAt };
  }
}

function writeData_(dataArray) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet_(ss, SHEET_DATA, ['chunk', 'meta']);
  var json = JSON.stringify(dataArray);
  var now = new Date().toISOString();
  var rows = [];
  for (var i = 0; i < json.length; i += CHUNK_SIZE) {
    rows.push([json.slice(i, i + CHUNK_SIZE), i === 0 ? now : '']);
  }
  if (rows.length === 0) rows.push(['[]', now]);

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 2).clearContent();
  }
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  return now;
}

function findUserByPin_(pin) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_USERS);
  if (!sheet) return null;
  var pinHash = hashPin_(pin);
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var rowHash = String(values[i][0] || '').trim();
    var role = String(values[i][1] || '').trim();
    var name = String(values[i][2] || '').trim();
    var active = values[i][3] === true || String(values[i][3]).toUpperCase() === 'TRUE';
    if (active && rowHash === pinHash) {
      return { role: role, name: name };
    }
  }
  return null;
}

function createSession_(user) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet_(ss, SHEET_SESSIONS, [
    'token_hash',
    'role',
    'name',
    'expires_at'
  ]);
  cleanupExpiredSessions_(sheet);
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  sheet.appendRow([hashToken_(token), user.role, user.name, expiresAt]);
  return { token: token, role: user.role, name: user.name, expiresAt: expiresAt };
}

function getSession_(token) {
  if (!token) return null;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  if (!sheet) return null;
  var tokHash = hashToken_(token);
  var values = sheet.getDataRange().getValues();
  var nowMs = Date.now();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === tokHash) {
      var expMs = Date.parse(values[i][3]);
      if (isNaN(expMs) || expMs < nowMs) {
        return null;
      }
      return {
        role: String(values[i][1] || '').trim(),
        name: String(values[i][2] || '').trim(),
        expiresAt: String(values[i][3] || '')
      };
    }
  }
  return null;
}

function deleteSession_(token) {
  if (!token) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  if (!sheet) return;
  var tokHash = hashToken_(token);
  var values = sheet.getDataRange().getValues();
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0] || '').trim() === tokHash) {
      sheet.deleteRow(i + 1);
    }
  }
}

function cleanupExpiredSessions_(sheet) {
  var values = sheet.getDataRange().getValues();
  var nowMs = Date.now();
  for (var i = values.length - 1; i >= 1; i--) {
    var expMs = Date.parse(values[i][3]);
    if (isNaN(expMs) || expMs < nowMs) {
      sheet.deleteRow(i + 1);
    }
  }
}

function indexById_(arr) {
  var map = {};
  (arr || []).forEach(function (item) {
    if (item && item.id) map[item.id] = item;
  });
  return map;
}

function stable_(v) {
  return JSON.stringify(v === undefined ? null : v);
}

/**
 * Kiểm tra quyền thay đổi dữ liệu giữa bản cũ (prev) và bản mới (next) dựa trên vai trò server.
 * Trả về chuỗi lỗi nếu vi phạm quyền, hoặc null nếu hợp lệ.
 */
function checkWritePermission_(role, prev, next) {
  if (!Array.isArray(next)) return 'Dữ liệu dự án không hợp lệ.';
  if (role === 'chutich') return null;

  var prevArr = Array.isArray(prev) ? prev : [];
  var prevMap = indexById_(prevArr);
  var nextMap = indexById_(next);

  // Không vai trò nào ngoài chutich được phép xóa dự án hoặc khôi phục danh mục làm mất dự án
  for (var pid in prevMap) {
    if (!nextMap[pid]) {
      return 'Chỉ Chủ tịch UBND phường mới có quyền xóa dự án hoặc khôi phục danh mục.';
    }
  }

  if (role === 'chuyenvien') {
    // Chuyên viên không được sửa nội dung bút phê / chỉ đạo của Chủ tịch đã ghi
    for (var id in nextMap) {
      var pOld = prevMap[id];
      var pNew = nextMap[id];
      if (!pOld) continue;
      var oldIss = indexById_(pOld.issues);
      var newIss = indexById_(pNew.issues);
      for (var iid in newIss) {
        var oDir = oldIss[iid] ? String(oldIss[iid].directive || '') : '';
        var nDir = String(newIss[iid].directive || '');
        if (oDir !== nDir) {
          return 'Chỉ Chủ tịch UBND phường mới có quyền ghi/sửa bút phê chỉ đạo.';
        }
      }
    }
    return null;
  }

  if (role === 'ketoan') {
    if (next.length !== prevArr.length) {
      return 'Vai trò Kế toán không có quyền thêm hoặc xóa dự án.';
    }
    for (var kid in nextMap) {
      var kOld = JSON.parse(JSON.stringify(prevMap[kid]));
      var kNew = JSON.parse(JSON.stringify(nextMap[kid]));
      delete kOld.disbursements;
      delete kNew.disbursements;
      delete kOld.history;
      delete kNew.history;
      if (stable_(kOld) !== stable_(kNew)) {
        return 'Vai trò Kế toán chỉ được phép cập nhật giải ngân & chứng từ KBNN.';
      }
    }
    return null;
  }

  if (role === 'nhathau') {
    if (next.length !== prevArr.length) {
      return 'Vai trò Ban QLDA / Nhà thầu không có quyền thêm hoặc xóa dự án.';
    }
    for (var nid in nextMap) {
      var nOld = JSON.parse(JSON.stringify(prevMap[nid]));
      var nNew = JSON.parse(JSON.stringify(nextMap[nid]));
      // Chỉ cho phép thay đổi constructionPct, thêm issue mới (không sửa directive), và history
      var oIssues = indexById_(nOld.issues);
      var mIssues = nNew.issues || [];
      for (var j = 0; j < mIssues.length; j++) {
        var iss = mIssues[j];
        if (!oIssues[iss.id]) {
          if (iss.directive) {
            return 'Ban QLDA / Nhà thầu không có quyền ghi bút phê chỉ đạo.';
          }
        } else {
          if (String(oIssues[iss.id].directive || '') !== String(iss.directive || '')) {
            return 'Ban QLDA / Nhà thầu không có quyền sửa bút phê chỉ đạo.';
          }
        }
      }
      delete nOld.constructionPct;
      delete nNew.constructionPct;
      delete nOld.issues;
      delete nNew.issues;
      delete nOld.history;
      delete nNew.history;
      if (stable_(nOld) !== stable_(nNew)) {
        return 'Vai trò Ban QLDA / Nhà thầu chỉ được phép cập nhật % thi công và gửi kiến nghị vướng mắc.';
      }
    }
    return null;
  }

  return 'Vai trò không được phép ghi dữ liệu.';
}

function doGet(e) {
  var token = (e && e.parameter && e.parameter.token) || '';
  var session = getSession_(token);
  if (!session) {
    return jsonOut_({
      ok: false,
      authRequired: true,
      error: 'Vui lòng đăng nhập bằng mã PIN để xem và đồng bộ dữ liệu.'
    });
  }
  var current = readData_();
  return jsonOut_({
    ok: true,
    authRequired: true,
    role: session.role,
    name: session.name,
    expiresAt: session.expiresAt,
    data: current.data,
    updatedAt: current.updatedAt
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || 'save');

    if (action === 'login') {
      var pin = String(body.pin || '').trim();
      var user = findUserByPin_(pin);
      if (!user) {
        return jsonOut_({
          ok: false,
          authRequired: true,
          error: 'Mã PIN không đúng hoặc tài khoản đã bị vô hiệu hóa.'
        });
      }
      var sess = createSession_(user);
      return jsonOut_({
        ok: true,
        authRequired: true,
        token: sess.token,
        role: sess.role,
        name: sess.name,
        expiresAt: sess.expiresAt
      });
    }

    if (action === 'logout') {
      deleteSession_(String(body.token || ''));
      return jsonOut_({ ok: true });
    }

    if (action === 'save') {
      var session = getSession_(String(body.token || ''));
      if (!session) {
        return jsonOut_({
          ok: false,
          authRequired: true,
          error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        });
      }
      var current = readData_();
      var permErr = checkWritePermission_(session.role, current.data, body.data);
      if (permErr) {
        return jsonOut_({
          ok: false,
          forbidden: true,
          error: permErr
        });
      }
      var updatedAt = writeData_(body.data);
      return jsonOut_({
        ok: true,
        authRequired: true,
        updatedAt: updatedAt
      });
    }

    return jsonOut_({ ok: false, error: 'Hành động không được hỗ trợ: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (e2) {}
  }
}
