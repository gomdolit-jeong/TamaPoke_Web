window.tamaPoke = {
    browserLanguage: () => navigator.language || "",
    viewportSize: () => [window.innerWidth, window.innerHeight],

    // 두 탭이 서로 세이브를 덮어쓰지 않도록, 새 탭이 열리면 먼저 열린 탭을 멈춥니다.
    claimTab: (page) => {
        if (!window.BroadcastChannel) return;
        const channel = new BroadcastChannel("tamapoke.tab");
        channel.onmessage = () => {
            channel.close();
            page.invokeMethodAsync("OnOtherTabOpened");
        };
        channel.postMessage("claim");
    },

    // 켜 둔 사이에 새 버전이 올라오면 알립니다. 지금 버전과 서버에 있는 버전의 지문을 5분마다, 그리고 이 탭으로 돌아올 때 견줍니다.
    watchVersion: (page) => {
        let known = Blazor.runtime.getConfig().resources.hash;
        const check = async () => {
            try {
                const response = await fetch("_framework/blazor.boot.json", { cache: "no-cache" });
                if (!response.ok) return;
                const { hash } = (await response.json()).resources;
                if (hash === known) return;
                known = hash;
                await page.invokeMethodAsync("OnNewVersion");
            } catch {
                // 연결이 끊겼으면 다음에 다시 봅니다.
            }
        };
        setInterval(check, 5 * 60 * 1000);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    },

    requestNotificationPermission: async () => {
        if (!("Notification" in window)) return false;
        return (await Notification.requestPermission()) === "granted";
    },

    // 탭을 보고 있을 때는 화면에서 바로 보이므로 알리지 않습니다.
    notify: (title, body) => {
        if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
        new Notification(title, { body });
    },

    // 세이브 내보내기: 글자를 파일로 내려받습니다.
    downloadText: (fileName, text) => {
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    // 목록에서 원하는 줄(예: 랭킹의 내 순위)이 보이도록 스크롤합니다.
    scrollToElement: (selector) => document.querySelector(selector)?.scrollIntoView({ block: "center", behavior: "smooth" }),

    prefersReducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    setDocumentLanguage: (language) => { document.documentElement.lang = language; },

    // [주파수 Hz, 길이 ms] 목록을 사각파로 재생합니다. 브라우저 정책상 첫 클릭 이후에만 소리가 납니다.
    playNotes: (notes) => {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;

        const context = window.tamaPoke.audioContext ??= new AudioContextClass();
        if (context.state === "suspended") context.resume();

        const volume = 0.12;
        const fade = 0.002; // 딸깍 소리를 막는 짧은 페이드
        let time = context.currentTime;
        for (const [frequency, ms] of notes) {
            const end = time + ms / 1000;
            if (frequency > 0) {
                const oscillator = context.createOscillator();
                const gain = context.createGain();
                oscillator.type = "square";
                oscillator.frequency.value = frequency;
                gain.gain.setValueAtTime(0, time);
                gain.gain.linearRampToValueAtTime(volume, time + fade);
                gain.gain.setValueAtTime(volume, end - fade);
                gain.gain.linearRampToValueAtTime(0, end);
                oscillator.connect(gain).connect(context.destination);
                oscillator.start(time);
                oscillator.stop(end);
            }
            time = end;
        }
    },
};

// 이모지를 도트 그림으로 보여 주는 글꼴. 못 받으면 이모지가 그대로 나옵니다. (그림: tools/make_icons.mjs)
window.tamaPoke.loadIconFont = (address) => {
    // 사파리 몇 버전은 색이 든 글꼴을 못 그리거나 다른 글자의 색까지 바꿔 놓아서, 거기서는 이모지를 그대로 둡니다. (webkit.org/b/262223, 281739, 304249)
    // 아이폰의 다른 앱 안에서 열면 사파리 버전이 없어서 iOS 버전으로 봅니다.
    const agent = navigator.userAgent, found = agent.match(/Version\/(\d+\.\d+)/) ?? agent.match(/ OS (\d+_\d+)\S* like Mac/);
    const version = Number(found?.[1].replace("_", "."));
    if ([[17, 17.2], [18, 18.4], [26.2, 26.4]].some(([from, to]) => version >= from && version < to)) return;

    // 모든 굵기를 맡는 글꼴로 적어야, 굵은 글씨에서도 그림을 두껍게 덧칠하지 않습니다.
    const font = new FontFace("TamaPoke Icons", `url(${address})`, { weight: "1 1000", unicodeRange: "U+2300-2BFF, U+FE0F, U+1F000-1FAFF" });
    document.fonts.add(font);
    font.load().catch(() => {});
};

// 화면 크기(PC): 기기마다 다르게 쓰도록 세이브가 아니라 이 브라우저에 저장합니다. 0이면 자동으로, 창에 맞춰 키웁니다.
const UI_SCALE_KEY = "tamapoke.uiScale";
let uiScale = 0;
try {
    const saved = parseFloat(localStorage.getItem(UI_SCALE_KEY));
    if (saved >= 0.5 && saved <= 2) uiScale = saved;
} catch {
    // 저장을 읽을 수 없으면 자동으로 둡니다.
}

window.tamaPoke.getUiScale = () => uiScale;

window.tamaPoke.setUiScale = (scale) => {
    uiScale = scale;
    fitLayout();
    try {
        if (scale === 0) localStorage.removeItem(UI_SCALE_KEY);
        else localStorage.setItem(UI_SCALE_KEY, String(scale));
    } catch {
        // 저장이 막혀 있어도 이번 화면에는 적용됩니다.
    }
};

// 창에 맞는 배율과 게임판 높이를 정해 CSS로 넘깁니다. 크기는 모두 배율 1일 때의 px입니다.
const FIT = {
    margin: 16, footer: 50,  // 양옆 여백 / 아래쪽 글과 위아래 여백 (배율과 상관없음)
    game: 328,               // 게임판 320 + 메뉴와의 사이 8
    height: [347, 399, 440], // 게임판 높이: 배틀에서 말풍선 줄을 접었을 때 / 다 보일 때 / 무대가 정사각형이 될 때
    menu: [120, 560],        // 메뉴 너비와 높이
    title: [464, 424],       // 시작 화면 왼쪽 그림의 너비와 높이
    ranks: [288, 830],       // 순위표 272 + 사이 16, 세 게임의 1~3위가 다 찼을 때의 높이
    board: 292,              // 배틀·미니게임 판
    phone: [38, 241],        // 휴대폰: 판의 양옆 / 위아래에 있는 것들 (이름, 기분, 아래쪽 글, 탭 바)
};

const fitLayout = () => {
    const root = document.documentElement.style, dot = 0.5 / (window.devicePixelRatio || 1), isPhone = window.innerWidth < 464;
    // 도트 한 점(1~3px)이 화면 픽셀에 고르게 떨어지는 배율만 씁니다. (어중간하면 점마다 크기가 달라 그림이 일그러져 보임)
    const snap = (scale) => Math.max(1, Math.floor(scale / dot + 0.001) * dot);
    const w = window.innerWidth - FIT.margin, h = window.innerHeight - FIT.footer;
    // 글이 많은 메뉴와 안쪽 창(도감, 설정 등)은 게임판보다 조금 덜 키워서 한눈에 더 많이 보이게 합니다.
    const inner = (scale) => snap(Math.min(scale * 0.8, h / FIT.menu[1]));

    let game = isPhone ? 1 : uiScale, panel = Math.min(game, snap(h / FIT.menu[1]));
    if (!game) {
        game = snap(h / FIT.height[1]);
        if (game === 1) game = snap(h / FIT.height[0]); // 낮은 창(작은 노트북)은 말풍선 줄을 접더라도 키웁니다.
        while (game > 1 && FIT.game * game + FIT.menu[0] * inner(game) > w) game = Math.max(1, game - dot);
        panel = inner(game);
    }
    root.setProperty("--tp-ui-scale", String(game));
    root.setProperty("--tp-panel-scale", String(panel / game)); // 게임판 안에서 다시 줄이는 비율
    root.setProperty("--tp-device-h", `${Math.floor(Math.min(FIT.height[2], Math.max(FIT.height[0], h / game)))}px`);
    root.setProperty("--tp-board-talk", isPhone || h / game >= FIT.height[1] ? "flex" : "none");
    root.setProperty("--tp-window-w", `${window.innerWidth / panel}px`);
    root.setProperty("--tp-window-h", `${window.innerHeight / panel}px`);

    // 시작 화면: 왼쪽 그림이 순위표보다 너무 커 보이지 않게 1.6배까지만 키웁니다.
    const limit = uiScale || Infinity, ranks = snap(h / FIT.ranks[1]);
    const title = snap(Math.min((w - FIT.ranks[0] * ranks) / FIT.title[0], h / FIT.title[1], ranks * 1.6));
    root.setProperty("--tp-rank-scale", String(Math.min(limit, ranks)));
    root.setProperty("--tp-title-scale", String(Math.min(limit, title)));

    root.setProperty("--tp-arena-scale", String(Math.max(0.9, Math.min(window.innerWidth - FIT.phone[0], window.innerHeight - FIT.phone[1]) / FIT.board)));
};

// 미니게임: 누른 곳을 게임판 좌표(288x288)로 바꿉니다. 판이 화면에 맞춰 커지므로 지금 보이는 크기로 잽니다.
window.tamaPoke.arenaPoint = (x, y) => {
    const arena = document.querySelector(".game-arena");
    if (!arena) return [0, 0];
    const box = arena.getBoundingClientRect(), zoom = parseFloat(getComputedStyle(arena.closest(".pet-layout")).zoom) || 1;
    // 확대(zoom)한 상자의 위치와 크기를 확대 전 값으로 알려 주는 브라우저가 있어서(예전 사파리), 그때는 확대한 값으로 바꿉니다.
    const fix = Math.abs(box.width - arena.offsetWidth) < 1 ? zoom : 1, unit = box.width * fix / arena.offsetWidth;
    return [(x - box.left * fix) / unit - arena.clientLeft, (y - box.top * fix) / unit - arena.clientTop];
};

// 화면이 뜨기 전에 바로 맞추고, 창 크기가 바뀌면 다시 맞춥니다.
fitLayout();
window.addEventListener("resize", fitLayout);

// 산책 화면에서는 오른쪽 버튼을 화면 옮기기에 쓰므로 브라우저 메뉴를 막습니다. (휴대폰 길게 누르기도 포함)
document.addEventListener("contextmenu", (e) => {
    if (e.target instanceof Element && e.target.closest(".walk-layer")) e.preventDefault();
});
