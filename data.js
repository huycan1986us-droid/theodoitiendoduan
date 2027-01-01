// =========================================================================
// DỮ LIỆU CHUẨN NGHIỆP VỤ ĐẦU TƯ CÔNG & XDCB — UBND PHƯỜNG QUY NHƠN ĐÔNG
// =========================================================================

window.APP_CONFIG = {
  locality: 'Phường Quy Nhơn Đông',
  committee: 'ỦY BAN NHÂN DÂN PHƯỜNG QUY NHƠN ĐÔNG',
  fiscalYear: 2027,
  disbursementTargetPct: 95,
  storageKey: 'qnd_dau_tu_cong_2027_dm_v2',
  budgetCeiling2027: {
    totalSource: 86077,
    savings5Pct: 4303.85,
    deliveredTotal: 81773.15,
    sources: {
      'Nguồn vốn đầu tư tập trung': { raw: 3327, savings: 166.35, delivered: 3160.65 },
      'Nguồn vốn cấp quyền sử dụng đất': { raw: 82750, savings: 4137.5, delivered: 78612.5 }
    }
  },
  syncUrlStorageKey: 'qnd_sync_url_v1',
  defaultSyncUrl: 'https://script.google.com/macros/s/AKfycbzF80wB3OY0qAQliNhWDi0NDP_rmqawR4NkmqknCAUUSqscITjZw9o4NLlENEg2gkoO/exec', // Đã gắn cố định link Web App Google Apps Script
  syncPollMs: 15000
};

window.ROLES = {
  viewer: {
    id: 'viewer',
    label: 'Chờ cấp quyền (Chỉ xem)',
    hint: 'Tài khoản mới đăng nhập: chỉ xem dữ liệu cho đến khi Chủ tịch cấp quyền thao tác.'
  },
  chutich: {
    id: 'chutich',
    label: 'Chủ tịch UBND phường',
    hint: 'Toàn quyền điều hành, ghi bút phê chỉ đạo trực tiếp, phê duyệt & chỉnh sửa mọi thông tin.'
  },
  chuyenvien: {
    id: 'chuyenvien',
    label: 'Chuyên viên ĐTC / ĐC-XD',
    hint: 'Cập nhật lộ trình 10 bước pháp lý (Luật NSNN 59/2026/QH16), số QĐ/hợp đồng, tiến độ thi công & báo cáo vướng mắc.'
  },
  ketoan: {
    id: 'ketoan',
    label: 'Kế toán / Tài chính phường',
    hint: 'Cập nhật kế hoạch vốn năm, nhập chứng từ tạm ứng / thanh toán qua Kho bạc Nhà nước.'
  },
  nhathau: {
    id: 'nhathau',
    label: 'Ban QLDA / Nhà thầu & TVGS',
    hint: 'Cập nhật % khối lượng thi công thực tế, nhật ký hiện trường & kiến nghị tháo gỡ vướng mắc.'
  }
};

// 10 BƯỚC QUY TRÌNH QUẢN LÝ DỰ ÁN ĐẦU TƯ CÔNG (LUẬT ĐTC & LUẬT NSNN SỐ 59/2026/QH16 — ÁP DỤNG TỪ 01/01/2027)
window.STEP_TEMPLATES = [
  {
    step: 1,
    short: 'Giao NV & HS',
    name: 'Bước 1: Giao nhiệm vụ & Chuẩn bị hồ sơ dự án',
    desc: 'Xác định sự cần thiết, quy mô, TMĐT dự kiến, cơ cấu nguồn vốn (NSNN / hợp pháp). Phân loại nhóm dự án.',
    tag: 'Phân loại nguồn vốn & nhóm dự án',
    tagType: ''
  },
  {
    step: 2,
    short: 'Thẩm định vốn',
    name: 'Bước 2: Thẩm định nguồn vốn & Khả năng cân đối vốn',
    desc: 'Cơ quan chuyên môn thẩm định tính khả thi, nguồn vốn và khả năng cân đối trung hạn & hằng năm.',
    tag: 'Thẩm định nguồn vốn',
    tagType: ''
  },
  {
    step: 3,
    short: 'Chủ trương ĐT',
    name: 'Bước 3: Quyết định / Phê duyệt chủ trương đầu tư',
    desc: 'Nghị quyết HĐND / Quyết định UBND theo phân cấp.',
    tag: 'Lưu ý: Dự án nhóm C áp dụng cơ chế miễn/rút gọn theo quy định mới',
    tagType: 'tag-teal'
  },
  {
    step: 4,
    short: 'Phê duyệt DA',
    name: 'Bước 4: Lập, thẩm định & Phê duyệt Dự án đầu tư',
    desc: 'Lập, thẩm định, phê duyệt Báo cáo NCKT hoặc Báo cáo KT-KT. Xác định tổng mức đầu tư chính thức.',
    tag: 'Báo cáo NCKT / Báo cáo KT-KT',
    tagType: ''
  },
  {
    step: 5,
    short: 'TKBVTC & DT',
    name: 'Bước 5: Lập, thẩm định & Phê duyệt Thiết kế BVTC - Dự toán',
    desc: 'Phê duyệt thiết kế bản vẽ thi công & dự toán chi tiết. (Gộp đồng bộ ở B4 nếu là thiết kế 1 bước).',
    tag: 'Phê duyệt Thiết kế & Dự toán',
    tagType: ''
  },
  {
    step: 6,
    short: 'Đấu thầu & HĐ',
    name: 'Bước 6: Kế hoạch LCNT, Đấu thầu & Ký kết hợp đồng',
    desc: 'Phê duyệt KHLCNT, tổ chức đấu thầu/chỉ định thầu, phê duyệt kết quả, ký kết hợp đồng thi công & tư vấn.',
    tag: 'Phải có quyết định giao vốn',
    tagType: 'tag-teal'
  },
  {
    step: 7,
    short: 'GPMB & KC',
    name: 'Bước 7: Tạm ứng hợp đồng, GPMB & Khởi công xây dựng',
    desc: 'Bàn giao mặt bằng, tạm ứng vốn theo hợp đồng, thông báo khởi công, triển khai thi công xây dựng.',
    tag: 'Kiểm soát tạm ứng hợp đồng',
    tagType: ''
  },
  {
    step: 8,
    short: 'NT & Thanh toán',
    name: 'Bước 8: Nghiệm thu giai đoạn & Thanh toán khối lượng hoàn thành',
    desc: 'Nghiệm thu khối lượng từng đợt, làm thủ tục giải ngân qua Kho bạc Nhà nước.',
    tag: 'CẢNH BÁO: Hạn chốt Kho bạc 31/01 năm sau',
    tagType: 'tag-warn'
  },
  {
    step: 9,
    short: 'Bàn giao SD',
    name: 'Bước 9: Nghiệm thu hoàn thành & Bàn giao đưa vào sử dụng',
    desc: 'Kiểm tra nghiệm thu hoàn thành công trình, bàn giao đưa vào khai thác, quản lý tài sản công.',
    tag: 'Bàn giao & Khai thác',
    tagType: ''
  },
  {
    step: 10,
    short: 'Quyết toán',
    name: 'Bước 10: Quyết toán vốn đầu tư dự án hoàn thành',
    desc: 'Lập, thẩm tra, phê duyệt quyết toán vốn đầu tư dự án hoàn thành; tất toán tài khoản dự án.',
    tag: 'Tất toán & Quyết toán niên độ',
    tagType: 'tag-teal'
  }
];

window.STEP_STATUS_META = {
  chua_thuc_hien: { label: 'Chưa thực hiện', cls: 'badge-neutral', pipe: '' },
  dang_thuc_hien: { label: 'Đang thực hiện', cls: 'badge-info', pipe: 'doing' },
  hoan_thanh: { label: 'Hoàn thành', cls: 'badge-success', pipe: 'done' },
  mien_rut_gon: { label: 'Miễn / Gộp bước', cls: 'badge-teal', pipe: 'exempt' },
  cham_tien_do: { label: 'Chậm tiến độ', cls: 'badge-danger', pipe: 'delayed' },
  vuong_mac: { label: 'Vướng mắc', cls: 'badge-warning', pipe: 'blocked' }
};

window.PROJECT_STATUS_META = {
  dung_tien_do: { label: 'Đúng tiến độ', cls: 'badge-info', color: '#2563eb' },
  cham_tien_do: { label: 'Chậm tiến độ', cls: 'badge-danger', color: '#dc2626' },
  vuong_mac: { label: 'Có vướng mắc', cls: 'badge-warning', color: '#d97706' },
  hoan_thanh: { label: 'Đã hoàn thành', cls: 'badge-success', color: '#059669' }
};

function makeDefaultSteps(decisionNo, startDate) {
  return window.STEP_TEMPLATES.map((tpl, idx) => ({
    step: tpl.step,
    status: idx === 0 ? 'dang_thuc_hien' : 'chua_thuc_hien',
    planDate: '',
    actualDate: idx === 0 ? (startDate || '') : '',
    docRef: idx === 0 ? (decisionNo || '') : '',
    owner: idx === 0 ? 'UBND phường Quy Nhơn Đông' : '',
    note: ''
  }));
}

window.makeDefaultSteps = makeDefaultSteps;

// DANH MỤC DỰ ÁN CHÍNH THỨC TỪ SHEET 2_Danh_muc_2027 (DỰ TOÁN CHI ĐTPT NĂM 2027 — LUẬT NSNN 59/2026/QH16)
window.SAMPLE_PROJECTS = [
  {
    id: '8220568',
    code: '8220568',
    name: 'Nâng cấp, sửa chữa, cải tạo, chỉnh trang các tuyến đường thuộc Nhơn Lý',
    investor: 'Ban Quản lý phường',
    projectType: 'Chuyển tiếp (KC 2026 → HT 2027)',
    sector: 'Giao thông - Hạ tầng',
    location: 'Nhơn Lý, phường Quy Nhơn Đông',
    fundingSource: 'Nguồn vốn cấp quyền sử dụng đất',
    totalBudget: 11546,
    prevDisbursed2025: 0,
    mediumTermPlan: 11000,
    plan2026: 5000,
    yearPlan: 4000,
    constructionPct: 45,
    status: 'dung_tien_do',
    policyDecisionNo: '2054/QĐ-UBND (14/8/2026)',
    decisionNo: '3746/QĐ-UBND (20/10/2026)',
    legalCondition: 'Đủ điều kiện (điểm a, b khoản 2 Điều 60 Luật 59/2026/QH16)',
    officer: 'Ban Quản lý phường',
    contractor: 'Đang cập nhật',
    supervisor: 'Đang cập nhật',
    startDate: '2026-08-14',
    endDate: '2027-12-31',
    scale: 'Dự án chuyển tiếp khởi công năm 2026, hoàn thành năm 2027; tổng mức đầu tư 11.546 trđ, mức chi 5 năm NS phường 11.000 trđ, KH vốn 2026 là 5.000 trđ, dự toán 2027 là 4.000 trđ.',
    steps: [
      { step: 1, status: 'hoan_thanh', planDate: '', actualDate: '2026-07-15', docRef: '', owner: 'Ban Quản lý phường', note: 'Đã hoàn thành chuẩn bị hồ sơ dự án.' },
      { step: 2, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-05', docRef: '', owner: 'Phòng KTHT&ĐT', note: 'Đã thẩm định nguồn vốn & khả năng cân đối.' },
      { step: 3, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-14', docRef: '2054/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định phê duyệt chủ trương đầu tư.' },
      { step: 4, status: 'hoan_thanh', planDate: '', actualDate: '2026-10-20', docRef: '3746/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định đầu tư dự án (TMĐT 11.546 trđ).' },
      { step: 5, status: 'hoan_thanh', planDate: '', actualDate: '2026-10-20', docRef: '3746/QĐ-UBND', owner: 'Ban Quản lý phường', note: 'Thiết kế & dự toán đã phê duyệt.' },
      { step: 6, status: 'hoan_thanh', planDate: '', actualDate: '2026-11-25', docRef: '', owner: 'Ban Quản lý phường', note: 'Đã tổ chức LCNT và ký hợp đồng khởi công năm 2026.' },
      { step: 7, status: 'dang_thuc_hien', planDate: '2027-09-30', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Dự án chuyển tiếp khởi công 2026, tiếp tục thi công năm 2027.' },
      { step: 8, status: 'dang_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Kế toán / Ban QLDA', note: 'Giải ngân dự toán 2027 (4.000 trđ); lưu ý hạn chốt Kho bạc 31/01/2028.' },
      { step: 9, status: 'chua_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 10, status: 'chua_thuc_hien', planDate: '2028-03-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' }
    ],
    disbursements: [],
    issues: [],
    history: [
      { time: '2026-12-24 14:10', role: 'Chuyên viên ĐTC / ĐC-XD', text: 'Nạp hồ sơ dự án chính thức từ Phụ lục 2_Danh_muc_2027 (Dự toán 2027: 4.000 trđ).' }
    ]
  },
  {
    id: '8218791',
    code: '8218791',
    name: 'Nâng cấp, sửa chữa, cải tạo, chỉnh trang các tuyến đường thuộc Nhơn Bình',
    investor: 'Ban Quản lý phường',
    projectType: 'Chuyển tiếp (KC 2026 → HT 2027)',
    sector: 'Giao thông - Hạ tầng',
    location: 'Nhơn Bình, phường Quy Nhơn Đông',
    fundingSource: 'Nguồn vốn cấp quyền sử dụng đất',
    totalBudget: 16089,
    prevDisbursed2025: 0,
    mediumTermPlan: 16000,
    plan2026: 5000,
    yearPlan: 4000,
    constructionPct: 40,
    status: 'dung_tien_do',
    policyDecisionNo: '2051/QĐ-UBND (14/8/2026)',
    decisionNo: '3745/QĐ-UBND (20/10/2026)',
    legalCondition: 'Đủ điều kiện (điểm a, b khoản 2 Điều 60 Luật 59/2026/QH16)',
    officer: 'Ban Quản lý phường',
    contractor: 'Đang cập nhật',
    supervisor: 'Đang cập nhật',
    startDate: '2026-08-14',
    endDate: '2027-12-31',
    scale: 'Dự án chuyển tiếp khởi công năm 2026, hoàn thành năm 2027; tổng mức đầu tư 16.089 trđ, mức chi 5 năm NS phường 16.000 trđ, KH vốn 2026 là 5.000 trđ, dự toán 2027 là 4.000 trđ.',
    steps: [
      { step: 1, status: 'hoan_thanh', planDate: '', actualDate: '2026-07-15', docRef: '', owner: 'Ban Quản lý phường', note: 'Đã hoàn thành chuẩn bị hồ sơ dự án.' },
      { step: 2, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-05', docRef: '', owner: 'Phòng KTHT&ĐT', note: 'Đã thẩm định nguồn vốn & khả năng cân đối.' },
      { step: 3, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-14', docRef: '2051/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định phê duyệt chủ trương đầu tư.' },
      { step: 4, status: 'hoan_thanh', planDate: '', actualDate: '2026-10-20', docRef: '3745/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định đầu tư dự án (TMĐT 16.089 trđ).' },
      { step: 5, status: 'hoan_thanh', planDate: '', actualDate: '2026-10-20', docRef: '3745/QĐ-UBND', owner: 'Ban Quản lý phường', note: 'Thiết kế & dự toán đã phê duyệt.' },
      { step: 6, status: 'hoan_thanh', planDate: '', actualDate: '2026-11-25', docRef: '', owner: 'Ban Quản lý phường', note: 'Đã tổ chức LCNT và ký hợp đồng khởi công năm 2026.' },
      { step: 7, status: 'dang_thuc_hien', planDate: '2027-09-30', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Dự án chuyển tiếp khởi công 2026, tiếp tục thi công năm 2027.' },
      { step: 8, status: 'dang_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Kế toán / Ban QLDA', note: 'Giải ngân dự toán 2027 (4.000 trđ); lưu ý hạn chốt Kho bạc 31/01/2028.' },
      { step: 9, status: 'chua_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 10, status: 'chua_thuc_hien', planDate: '2028-03-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' }
    ],
    disbursements: [],
    issues: [],
    history: [
      { time: '2026-12-24 14:10', role: 'Chuyên viên ĐTC / ĐC-XD', text: 'Nạp hồ sơ dự án chính thức từ Phụ lục 2_Danh_muc_2027 (Dự toán 2027: 4.000 trđ).' }
    ]
  },
  {
    id: '8220539',
    code: '8220539',
    name: 'Xây dựng hoa viên khu đất CX-01 dọc kè Lý Chánh - Lý Hòa',
    investor: 'Ban Quản lý phường',
    projectType: 'Khởi công mới năm 2027',
    sector: 'Chỉnh trang đô thị',
    location: 'Khu đất CX-01 dọc kè Lý Chánh - Lý Hòa, phường Quy Nhơn Đông',
    fundingSource: 'Nguồn vốn cấp quyền sử dụng đất',
    totalBudget: 8198,
    prevDisbursed2025: 0,
    mediumTermPlan: 8000,
    plan2026: 0,
    yearPlan: 5000,
    constructionPct: 0,
    status: 'dung_tien_do',
    policyDecisionNo: '2047/QĐ-UBND (13/8/2026)',
    decisionNo: '4545/QĐ-UBND (19/11/2026)',
    legalCondition: 'Đã có quyết định đầu tư; đủ điều kiện giao dự toán 2027 (điểm b khoản 2 Điều 60 Luật 59/2026/QH16)',
    officer: 'Ban Quản lý phường',
    contractor: 'Chưa lựa chọn (KC mới 2027)',
    supervisor: 'Chưa lựa chọn',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    scale: 'Dự án khởi công mới năm 2027; tổng mức đầu tư 8.198 trđ, mức chi 5 năm NS phường 8.000 trđ, dự toán 2027 là 5.000 trđ.',
    steps: [
      { step: 1, status: 'hoan_thanh', planDate: '', actualDate: '2026-07-20', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 2, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-05', docRef: '', owner: 'Phòng KTHT&ĐT', note: '' },
      { step: 3, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-13', docRef: '2047/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định phê duyệt chủ trương đầu tư.' },
      { step: 4, status: 'hoan_thanh', planDate: '', actualDate: '2026-11-19', docRef: '4545/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định đầu tư dự án (TMĐT 8.198 trđ); đủ điều kiện giao dự toán 2027.' },
      { step: 5, status: 'dang_thuc_hien', planDate: '2027-02-28', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Hoàn thiện TKBVTC - Dự toán (hoặc gộp nếu thiết kế 1 bước).' },
      { step: 6, status: 'chua_thuc_hien', planDate: '2027-04-15', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Tổ chức LCNT sau khi có QĐ giao dự toán 2027.' },
      { step: 7, status: 'chua_thuc_hien', planDate: '2027-05-01', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 8, status: 'chua_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Kế toán / Ban QLDA', note: 'Hạn chốt giải ngân Kho bạc 31/01/2028.' },
      { step: 9, status: 'chua_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 10, status: 'chua_thuc_hien', planDate: '2028-03-31', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' }
    ],
    disbursements: [],
    issues: [],
    history: [
      { time: '2026-12-24 14:10', role: 'Chuyên viên ĐTC / ĐC-XD', text: 'Nạp hồ sơ dự án khởi công mới 2027 từ Phụ lục 2_Danh_muc_2027 (Dự toán 2027: 5.000 trđ).' }
    ]
  },
  {
    id: '8131397',
    code: '8131397',
    name: 'Nâng cấp Trường Tiểu học và Trung học cơ sở Nhơn Lý; hạng mục: Xây dựng khối nhà 03 tầng và các hạng mục phụ trợ',
    investor: 'Ban Quản lý phường',
    projectType: 'Khởi công mới năm 2027',
    sector: 'Giáo dục',
    location: 'Nhơn Lý, phường Quy Nhơn Đông',
    fundingSource: 'Nguồn vốn cấp quyền sử dụng đất',
    totalBudget: 32443,
    prevDisbursed2025: 0,
    mediumTermPlan: 32000,
    plan2026: 0,
    yearPlan: 15000,
    constructionPct: 0,
    status: 'dung_tien_do',
    policyDecisionNo: '1994/QĐ-UBND (06/8/2026)',
    decisionNo: '4717/QĐ-UBND (08/12/2026)',
    legalCondition: 'Đã có quyết định đầu tư; đủ điều kiện giao dự toán 2027 (điểm b khoản 2 Điều 60 Luật 59/2026/QH16)',
    officer: 'Ban Quản lý phường',
    contractor: 'Chưa lựa chọn (KC mới 2027)',
    supervisor: 'Chưa lựa chọn',
    startDate: '2027-01-01',
    endDate: '2028-08-30',
    scale: 'Dự án khởi công mới năm 2027; xây dựng khối nhà 03 tầng và các hạng mục phụ trợ; TMĐT 32.443 trđ, mức chi 5 năm NS phường 32.000 trđ, dự toán 2027 là 15.000 trđ.',
    steps: [
      { step: 1, status: 'hoan_thanh', planDate: '', actualDate: '2026-07-10', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 2, status: 'hoan_thanh', planDate: '', actualDate: '2026-07-28', docRef: '', owner: 'Phòng KTHT&ĐT', note: '' },
      { step: 3, status: 'hoan_thanh', planDate: '', actualDate: '2026-08-06', docRef: '1994/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định phê duyệt chủ trương đầu tư.' },
      { step: 4, status: 'hoan_thanh', planDate: '', actualDate: '2026-12-08', docRef: '4717/QĐ-UBND', owner: 'UBND phường Quy Nhơn Đông', note: 'Quyết định đầu tư dự án (TMĐT 32.443 trđ); đủ điều kiện giao dự toán 2027.' },
      { step: 5, status: 'dang_thuc_hien', planDate: '2027-03-15', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Lập, thẩm định & phê duyệt TKBVTC - Dự toán.' },
      { step: 6, status: 'chua_thuc_hien', planDate: '2027-05-01', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: 'Tổ chức đấu thầu sau khi có QĐ giao dự toán 2027.' },
      { step: 7, status: 'chua_thuc_hien', planDate: '2027-05-20', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 8, status: 'chua_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: '', owner: 'Kế toán / Ban QLDA', note: 'Giải ngân dự toán 2027 (15.000 trđ); hạn chốt Kho bạc 31/01/2028.' },
      { step: 9, status: 'chua_thuc_hien', planDate: '2028-08-30', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' },
      { step: 10, status: 'chua_thuc_hien', planDate: '2028-11-30', actualDate: '', docRef: '', owner: 'Ban Quản lý phường', note: '' }
    ],
    disbursements: [],
    issues: [],
    history: [
      { time: '2026-12-24 14:10', role: 'Chuyên viên ĐTC / ĐC-XD', text: 'Nạp hồ sơ dự án khởi công mới 2027 từ Phụ lục 2_Danh_muc_2027 (Dự toán 2027: 15.000 trđ).' }
    ]
  },
  {
    id: 'QND-2027-QT',
    code: 'QND-2027-QT',
    name: 'Vốn thanh toán các công trình quyết toán (Nguồn vốn đầu tư tập trung)',
    investor: 'Ban Quản lý phường / UBND phường',
    projectType: 'Thanh toán công trình quyết toán',
    sector: 'Hành chính công',
    location: 'Địa bàn phường Quy Nhơn Đông',
    fundingSource: 'Nguồn vốn đầu tư tập trung',
    totalBudget: 1000,
    prevDisbursed2025: 0,
    mediumTermPlan: 1000,
    plan2026: 0,
    yearPlan: 1000,
    constructionPct: 100,
    status: 'dung_tien_do',
    policyDecisionNo: 'Theo QĐ giao dự toán NSNN 2027',
    decisionNo: 'Thanh toán các công trình đã phê duyệt quyết toán',
    legalCondition: 'Phân bổ chi tiết từ nguồn vốn đầu tư tập trung năm 2027 (Mục I.1 Phụ lục 2_Danh_muc_2027)',
    officer: 'Kế toán / Ban Quản lý phường',
    contractor: 'Các nhà thầu đã hoàn thành quyết toán',
    supervisor: '—',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    scale: 'Bố trí 1.000 trđ từ nguồn vốn đầu tư tập trung năm 2027 (trên tổng 3.160,65 trđ sau tiết kiệm 5%) để thanh toán các công trình quyết toán.',
    steps: [
      { step: 1, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 2, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'Phòng KTHT&ĐT', note: '' },
      { step: 3, status: 'mien_rut_gon', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: 'Khoản vốn thanh toán quyết toán.' },
      { step: 4, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 5, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 6, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 7, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 8, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 9, status: 'hoan_thanh', planDate: '', actualDate: '', docRef: '', owner: 'UBND phường', note: '' },
      { step: 10, status: 'dang_thuc_hien', planDate: '2027-12-31', actualDate: '', docRef: 'Mục I.1 - PL 2027', owner: 'Kế toán phường', note: 'Thanh toán dứt điểm các công trình đã phê duyệt quyết toán, không để nợ đọng XDCB.' }
    ],
    disbursements: [],
    issues: [],
    history: [
      { time: '2026-12-24 14:10', role: 'Chuyên viên ĐTC / ĐC-XD', text: 'Nạp khoản mục Mục I.1 từ Phụ lục 2_Danh_muc_2027 (Dự toán 2027: 1.000 trđ).' }
    ]
  }
];

