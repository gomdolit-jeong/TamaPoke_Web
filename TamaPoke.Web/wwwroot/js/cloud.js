// 구글 로그인과 클라우드 세이브. 아래 설정값은 공개되는 식별값이고, 접근은 Firestore 규칙으로 막습니다.
// (본인 계정의 saves/{uid} 문서만 읽고 쓸 수 있음)
const FIREBASE_VERSION = "12.19.0";
const BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

const firebaseConfig = {
    apiKey: "AIzaSyBd08Nlr2P9gHR6hCDdxGLLwfSV0J21uKM",
    authDomain: "tamapoke-b6130.firebaseapp.com",
    projectId: "tamapoke-b6130",
    storageBucket: "tamapoke-b6130.firebasestorage.app",
    messagingSenderId: "28198197455",
    appId: "1:28198197455:web:becd7879db6c2f6289bfba",
};

let auth, authApi, app, firestore;

async function db() {
    if (!firestore) {
        const api = await import(`${BASE}/firebase-firestore.js`);
        firestore = { api, instance: api.getFirestore(app) };
    }
    return firestore;
}

export async function init(dotnet) {
    const appApi = await import(`${BASE}/firebase-app.js`);
    authApi = await import(`${BASE}/firebase-auth.js`);
    app = appApi.initializeApp(firebaseConfig);
    auth = authApi.getAuth(app);

    authApi.onAuthStateChanged(auth, (user) => dotnet.invokeMethodAsync("OnAuthChanged", user ? user.uid : null));
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") dotnet.invokeMethodAsync("OnPageHidden");
    });
}

// 성공하면 빈 문자열, 실패하면 오류 코드를 돌려줍니다.
export async function signIn() {
    try {
        await authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider());
        return "";
    } catch (error) {
        return error.code || "unknown";
    }
}

export function signOut() {
    return authApi.signOut(auth);
}

// "버전\n세이브 JSON"을 돌려줍니다. 세이브가 없으면 빈 문자열입니다.
export async function load() {
    const { api, instance } = await db();
    const snapshot = await api.getDoc(api.doc(instance, "saves", auth.currentUser.uid));
    if (!snapshot.exists()) return "";
    const value = snapshot.data();
    return `${value.version}\n${value.data}`;
}

// 서버 버전이 expected와 같을 때만 저장하고 새 버전을 돌려줍니다.
// 다른 기기가 먼저 저장했으면 저장하지 않고 음수(0 - 서버 버전)를 돌려줍니다.
export async function save(json, expected) {
    const { api, instance } = await db();
    const ref = api.doc(instance, "saves", auth.currentUser.uid);
    return api.runTransaction(instance, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.exists() ? snapshot.data().version : 0;
        if (current !== expected) return -current;

        const next = current + 1;
        transaction.set(ref, { data: json, version: next, savedAt: api.serverTimestamp() });
        return next;
    });
}

// --- 순위표: {이름}/{시즌}/players/{uid} ---
// 이름은 arena(대전)·survival(서바이벌)·defense(디펜스), 시즌은 주 번호(2026-W52) 또는 역대(all)입니다.
// 읽기는 로그인하지 않아도 되고, 쓰기는 본인 문서만 됩니다. 값은 firestore.rules가 다시 확인합니다.
const rankField = (name) => (name === "arena" ? "points" : "score");

function rankDoc(api, instance, name, season) {
    return api.doc(instance, name, season, "players", auth.currentUser.uid);
}

function rankEntry(snapshot) {
    const { updatedAt, ...value } = snapshot.data();
    return { uid: snapshot.id, ...value };
}

async function rankList(api, instance, name, season, limit) {
    const players = api.collection(instance, name, season, "players");
    return (await api.getDocs(api.query(players, api.orderBy(rankField(name), "desc"), api.limit(limit)))).docs.map(rankEntry);
}

// 내 기록과 상위 limit명을 JSON으로 돌려줍니다.
export async function rankLoad(name, season, limit) {
    const { api, instance } = await db();
    const [top, me] = await Promise.all([
        rankList(api, instance, name, season, limit),
        api.getDoc(rankDoc(api, instance, name, season)),
    ]);
    return JSON.stringify({ me: me.exists() ? rankEntry(me) : null, top });
}

// 로그인하지 않아도 상위 limit명만 읽습니다. (시작 화면, 지난주 1위)
export async function rankTop(name, season, limit) {
    const { api, instance } = await db();
    return JSON.stringify({ top: await rankList(api, instance, name, season, limit) });
}

// 여러 시즌에 남긴 내 기록을 JSON 배열로 돌려줍니다. (없는 시즌은 뺌)
export async function rankMine(name, seasons) {
    const { api, instance } = await db();
    const found = await Promise.all(seasons.map((season) => api.getDoc(rankDoc(api, instance, name, season))));
    return JSON.stringify(found.filter((snapshot) => snapshot.exists()).map(rankEntry));
}

// 성공하면 빈 문자열, 실패하면 오류 코드를 돌려줍니다. onlyBetter면 저장된 점수보다 높을 때만 저장합니다.
export async function rankSave(name, season, json, onlyBetter) {
    try {
        const { api, instance } = await db();
        const { uid, ...value } = JSON.parse(json);
        const ref = rankDoc(api, instance, name, season);
        if (onlyBetter) {
            const old = await api.getDoc(ref);
            if (old.exists() && old.data()[rankField(name)] >= value[rankField(name)]) return "";
        }
        await api.setDoc(ref, { ...value, updatedAt: api.serverTimestamp() });
        return "";
    } catch (error) {
        return error.code || "unknown";
    }
}
