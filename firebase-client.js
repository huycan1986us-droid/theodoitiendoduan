// Firebase Web SDK Adapter (ES Module via CDN — zero bundler required)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const ADMIN_EMAIL = 'khaitam169@gmail.com';

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

let app = null;
let auth = null;
let db = null;
let currentUser = null;
let currentProfile = null;
let unsubProjects = null;
let unsubUsers = null;
let initPromise = null;
let onDataCallback = null;
let onAuthCallback = null;
let onUsersCallback = null;
let onErrorCallback = null;
const lastSnapshotMap = new Map();

function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: (u?.providerData || []).map((p) => ({
        providerId: p.providerId || null,
        email: p.email || null
      }))
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  if (onErrorCallback) onErrorCallback(errInfo);
  throw new Error(JSON.stringify(errInfo));
}

function getStandaloneUrl() {
  const u = new URL(window.location.href);
  if (u.hostname === '127.0.0.1') {
    u.hostname = 'localhost';
  }
  return u.toString();
}

function cleanupListeners() {
  if (unsubProjects) {
    unsubProjects();
    unsubProjects = null;
  }
  if (unsubUsers) {
    unsubUsers();
    unsubUsers = null;
  }
}

async function ensureUserProfile(user) {
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    currentProfile = snap.data();
    return currentProfile;
  }
  const defaultRole =
    user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() && user.emailVerified
      ? 'chutich'
      : 'viewer';
  const profile = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || 'Cán bộ',
    role: defaultRole,
    updatedAt: new Date().toISOString()
  };
  await setDoc(userRef, profile);
  currentProfile = profile;
  return profile;
}

function sanitizeProjectForFirestore(p, user) {
  const now = new Date().toISOString();
  return {
    ...p,
    id: String(p.id),
    code: String(p.code || ''),
    name: String(p.name || ''),
    investor: String(p.investor || ''),
    fundingSource: String(p.fundingSource || ''),
    projectType: String(p.projectType || ''),
    sector: String(p.sector || ''),
    location: String(p.location || ''),
    totalBudget: Number(p.totalBudget || 0),
    yearPlan: Number(p.yearPlan || 0),
    status: p.status || 'dung_tien_do',
    constructionPct: Number(p.constructionPct || 0),
    ownerId: p.ownerId || user.uid,
    updatedBy: user.uid,
    updatedAt: now
  };
}

function attachListeners(user) {
  cleanupListeners();

  unsubProjects = onSnapshot(
    collection(db, 'projects'),
    async (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (list.length === 0 && currentProfile?.role === 'chutich' && Array.isArray(window.SAMPLE_PROJECTS)) {
        try {
          const batch = writeBatch(db);
          window.SAMPLE_PROJECTS.forEach((sp) => {
            const clean = sanitizeProjectForFirestore(sp, user);
            batch.set(doc(db, 'projects', clean.id), clean);
          });
          await batch.commit();
          return;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'projects');
        }
      }
      lastSnapshotMap.clear();
      list.forEach((p) => {
        lastSnapshotMap.set(p.id, JSON.stringify(p));
      });
      if (onDataCallback) onDataCallback(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
  );

  if (currentProfile?.role === 'chutich') {
    unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const users = snap.docs.map((d) => ({ ...d.data(), uid: d.id }));
        if (onUsersCallback) onUsersCallback(users);
      },
      (err) => console.warn('Không tải được danh sách thành viên:', err.message)
    );
  } else if (onUsersCallback) {
    onUsersCallback([]);
  }
}

async function init() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const resp = await fetch('./firebase-applet-config.json', { cache: 'no-cache' });
    if (!resp.ok) throw new Error('Không tải được cấu hình dịch vụ.');
    const firebaseConfig = await resp.json();
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if (!user) {
        currentProfile = null;
        cleanupListeners();
        if (onAuthCallback) onAuthCallback(null, null);
        return;
      }
      try {
        const profile = await ensureUserProfile(user);
        attachListeners(user);
        if (onAuthCallback) onAuthCallback(user, profile);
      } catch (err) {
        console.error('Lỗi khởi tạo hồ sơ người dùng:', err);
        if (onAuthCallback) onAuthCallback(user, { uid: user.uid, email: user.email, displayName: user.displayName, role: 'viewer' });
      }
    });
  })();
  return initPromise;
}

async function signInGoogle() {
  const standalone = new URL(window.location.href);
  if (standalone.hostname === '127.0.0.1') {
    standalone.hostname = 'localhost';
    window.location.replace(standalone.toString());
    return null;
  }
  await init();
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (err) {
    const code = err?.code || '';
    const isPopupErr =
      window.self !== window.top ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain';
    if (isPopupErr) {
      err.standaloneUrl = getStandaloneUrl();
    }
    throw err;
  }
}

async function signOutGoogle() {
  await init();
  cleanupListeners();
  await signOut(auth);
}

async function saveAllProjects(projects) {
  await init();
  if (!auth.currentUser) {
    await signInGoogle();
    if (!auth.currentUser) return false;
  }
  const user = auth.currentUser;
  const role = currentProfile?.role || 'viewer';
  if (role === 'viewer') {
    throw new Error('Tài khoản đang ở chế độ chờ cấp quyền (Chỉ xem).');
  }

  const now = new Date().toISOString();
  const nextIds = new Set(projects.map((p) => String(p.id)));
  const batch = writeBatch(db);
  let writeCount = 0;

  try {
    for (const p of projects) {
      const id = String(p.id);
      const prevRaw = lastSnapshotMap.get(id);
      if (!prevRaw) {
        if (role === 'chutich' || role === 'chuyenvien') {
          const clean = sanitizeProjectForFirestore(p, user);
          batch.set(doc(db, 'projects', id), clean);
          writeCount++;
        }
        continue;
      }
      const prev = JSON.parse(prevRaw);
      const curr = p;
      if (role === 'ketoan') {
        const patch = {};
        if (JSON.stringify(prev.disbursements || []) !== JSON.stringify(curr.disbursements || [])) {
          patch.disbursements = curr.disbursements || [];
        }
        if (JSON.stringify(prev.history || []) !== JSON.stringify(curr.history || [])) {
          patch.history = curr.history || [];
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedBy = user.uid;
          patch.updatedAt = now;
          await updateDoc(doc(db, 'projects', id), patch);
          writeCount++;
        }
      } else if (role === 'nhathau') {
        const patch = {};
        if (Number(prev.constructionPct || 0) !== Number(curr.constructionPct || 0)) {
          patch.constructionPct = Number(curr.constructionPct || 0);
        }
        if (JSON.stringify(prev.issues || []) !== JSON.stringify(curr.issues || [])) {
          patch.issues = curr.issues || [];
        }
        if (JSON.stringify(prev.history || []) !== JSON.stringify(curr.history || [])) {
          patch.history = curr.history || [];
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedBy = user.uid;
          patch.updatedAt = now;
          await updateDoc(doc(db, 'projects', id), patch);
          writeCount++;
        }
      } else {
        if (JSON.stringify(prev) !== JSON.stringify(curr)) {
          const clean = sanitizeProjectForFirestore(curr, user);
          batch.set(doc(db, 'projects', id), clean);
          writeCount++;
        }
      }
    }

    if (role === 'chutich') {
      lastSnapshotMap.forEach((_, id) => {
        if (!nextIds.has(id)) {
          batch.delete(doc(db, 'projects', id));
          writeCount++;
        }
      });
    }

    if (writeCount > 0 && (role === 'chutich' || role === 'chuyenvien')) {
      await batch.commit();
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'projects');
  }
}

async function deleteProject(projectId) {
  await init();
  if (!auth.currentUser) {
    await signInGoogle();
    if (!auth.currentUser) return false;
  }
  try {
    await deleteDoc(doc(db, 'projects', String(projectId)));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
  }
}

async function updateUserRole(uid, newRole) {
  await init();
  if (!auth.currentUser) return false;
  try {
    await setDoc(
      doc(db, 'users', String(uid)),
      { role: String(newRole), updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

window.firebaseBackend = {
  init,
  signInGoogle,
  signOutGoogle,
  saveAllProjects,
  deleteProject,
  updateUserRole,
  getCurrentUser: () => currentUser,
  getCurrentProfile: () => currentProfile,
  setCallbacks: ({ onData, onAuth, onUsers, onError }) => {
    onDataCallback = onData;
    onAuthCallback = onAuth;
    onUsersCallback = onUsers;
    onErrorCallback = onError;
  }
};
