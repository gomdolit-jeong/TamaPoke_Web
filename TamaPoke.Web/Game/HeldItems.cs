using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 지닌 물건: 서바이벌의 보스 상자와 디펜스의 보스 보상에서 셋 중 하나를 고릅니다.
// 그 판 동안만 지니고, 같은 물건은 한 판에 한 번만 나옵니다. 손해 보는 물건은 없습니다.
// 효과 수치는 게임 쪽(js/survival.js와 js/defense.js의 HELD), 이름과 설명은 lang의 web.held.*에 있습니다.
public static class HeldItems
{
    // 순서는 아이콘 그림(ui/held_items.png)의 칸 순서입니다. (그림은 tools/make_held_icons.mjs로 만듦)
    public static readonly string[] Ids =
    [
        "leftovers", "focusSash", "assaultVest", "rockyHelmet", "muscleBand", "wiseGlasses", "expertBelt",
        "scopeLens", "quickClaw", "wideLens", "ironBall", "luckyEgg", "kingsRock", "lightClay",
    ];

    public static string Name(string? id) => L.T($"web.held.{id}");

    // mode: survival 또는 defense (같은 물건도 모드마다 효과가 다릅니다)
    public static string Text(string? id, string mode) => L.T($"web.held.{id}.{mode}");

    // 아이콘 칸 번호 (css의 .held-icon이 씀)
    public static string IconStyle(string? id) => $"--held:{Math.Max(0, Array.IndexOf(Ids, id))}";
}
