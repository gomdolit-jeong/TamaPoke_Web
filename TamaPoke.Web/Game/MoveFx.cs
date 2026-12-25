using System.Text.RegularExpressions;
using TamaPoke.Web.Sprites;

namespace TamaPoke.Web.Game;

// 배틀에서 기술을 쓸 때 보이는 모습
//   Scene: 장면 그림 이름 (wwwroot/js/battle-scenes.js의 SCENES, battle-boosts.js의 BOOSTS). 비어 있으면 그림 없이 모션만
//   Dash: 상대에게 가서 부딪히는 움직임 (wwwroot/js/battle-dots.js의 DASH). 비어 있으면 제자리에서 짧게 튀어나가는 모션만
//   Motion: 쓰는 쪽 스프라이트 모션. OnUser: 상대가 아니라 쓰는 쪽에 보이는 장면인지 (변화 기술)
//   WithScene: 모션을 장면과 함께 시작해서 장면이 끝날 때까지 재생하는지 (능력을 올리는 기술)
public readonly record struct MoveLook(string Scene, string Dash = "", int Motion = PokemonAnim.ATTACK, bool OnUser = false, bool WithScene = false);

public static partial class MoveFx
{
    // 온몸으로 부딪히는 기술만 상대에게 갑니다. 할퀴기·물기·펀치는 예전 본가처럼 제자리에서 짧게 튀어나가고 상대 위에 그림이 나옵니다.
    private static readonly Dictionary<string, string> Dashes = ByMove(new()
    {
        ["dash"] = """
            Tackle|Take Down|Double-Edge|Headbutt|Giga Impact|Skull Bash|Head Charge|Zen Headbutt|Iron Head|Rage|Thrash|Raging Bull|Strength|Endeavor|Flail|
            Retaliate|Return|Frustration|Facade|Last Resort|Rock Climb|Bide|Flame Charge|Flare Blitz|V-create|Wild Charge|Spark|Nuzzle|Zing Zap|Bolt Strike|
            Fusion Bolt|Double Shock|Wood Hammer|Head Smash|Wave Crash|Waterfall|Liquidation|Dive|Dragon Rush|Outrage|Glaive Rush|Brave Bird|Sunsteel Strike|
            Psyshield Bash|Heart Stamp|Lunge|Headlong Rush|High Horsepower|Dig|Collision Course|Spirit Break|Spectral Thief|Payback|Assurance|Power Trip|
            Punishment|Foul Play|Comeuppance|Thief|Covet|Reversal|Revenge|Counter|Order Up|Submission
            """,
        ["quick"] = """
            Quick Attack|Extreme Speed|Aqua Jet|Accelerock|Shadow Sneak|Sucker Punch|Pursuit|Feint Attack|Feint|First Impression|Fake Out|U-turn|Flip Turn|
            Phantom Force|Shadow Force|Electro Drift|Acrobatics|False Surrender|Skitter Smack
            """,
        ["leap"] = """
            Body Slam|Heavy Slam|Heat Crash|Body Press|Flying Press|Bounce|Fly|Sky Drop|Sky Attack|Dragon Ascent|Play Rough|Triple Dive|Seismic Toss|
            Circle Throw|Vital Throw|Storm Throw|Stomp|High Jump Kick|Jump Kick
            """,
        ["spin"] = "Rollout|Ice Ball|Steamroller|Rapid Spin|Gyro Ball|Ice Spinner|Mortal Spin|Spin Out|Steel Roller|Flame Wheel|Aura Wheel",
    });

    // 이름을 들으면 떠오르는 모습으로 나눈 장면. 여기 없는 기술은 SceneForType을 씁니다.
    private static readonly Dictionary<string, string> Scenes = ByMove(new()
    {
        // 닿는 기술
        ["bite"] = """
            Bite|Crunch|Bug Bite|Fire Fang|Ice Fang|Thunder Fang|Poison Fang|Super Fang|Hyper Fang|Psychic Fangs|Jaw Lock|Fishious Rend|Clamp
            """,
        ["claw"] = "Scratch|Fury Swipes|Crush Claw|Shadow Claw|Dragon Claw|Metal Claw|Dire Claw|Multi-Attack|Population Bomb",
        ["slash"] = """
            Slash|Cut|False Swipe|Night Slash|Leaf Blade|Solar Blade|Psyblade|Aerial Ace|Sacred Sword|Secret Sword|Razor Shell|Bitter Blade|Stone Axe|Kowtow Cleave|Mighty Cleave|Fury Cutter|Karate Chop|Throat Chop|Brick Break|Wing Attack|
            Steel Wing|Spacial Rend|Brutal Swing|Darkest Lariat
            """,
        ["cross"] = "X-Scissor|Cross Poison|Cross Chop|Dual Chop|Guillotine|Vise Grip|Dual Wingbeat",
        ["punch"] = """
            Fire Punch|Ice Punch|Thunder Punch|Shadow Punch|Mach Punch|Bullet Punch|Focus Punch|Dynamic Punch|Mega Punch|Comet Punch|Dizzy Punch|Drain Punch|
            Power-Up Punch|Sky Uppercut|Hammer Arm|Ice Hammer|Meteor Mash|Rage Fist|Plasma Fists|Jet Punch|Wicked Blow|Double Iron Bash|Arm Thrust|Force Palm|
            Close Combat|Superpower|Rock Smash|Crabhammer|Dragon Hammer|Gigaton Hammer|Needle Arm|Knock Off
            """,
        ["kick"] = """
            Double Kick|Triple Kick|Rolling Kick|Low Kick|Low Sweep|Mega Kick|Blaze Kick|Trop Kick|Axe Kick|Stomp|High Jump Kick|Jump Kick|Aqua Step
            """,
        ["horn"] = """
            Horn Attack|Horn Drill|Fury Attack|Megahorn|Horn Leech|Peck|Drill Peck|Drill Run|Hyper Drill|Pluck|Smart Strike|Fell Stinger|Bolt Beak|Beak Blast|
            Poison Jab|Branch Poke
            """,
        ["whip"] = """
            Vine Whip|Power Whip|Tail Slap|Iron Tail|Aqua Tail|Dragon Tail|Poison Tail|Slam|Wrap|Bind|Constrict|Fire Lash|Breaking Swipe|Lick|Wring Out|
            Crush Grip
            """,

        // 땅과 바위
        ["rocks"] = "Rock Throw|Rock Slide|Rock Tomb|Rock Blast|Smack Down|Ancient Power|Rock Wrecker|Diamond Storm|Salt Cure|Avalanche|Icicle Crash|Grav Apple",
        ["spikes"] = "Stone Edge|Precipice Blades|Drum Beating",
        ["quake"] = "Earthquake|Magnitude|Bulldoze|Fissure|Land’s Wrath|Thousand Waves|Stomping Tantrum|Earth Power",

        // 날아가는 기술
        ["stream"] = """
            Ember|Incinerate|Water Gun|Bubble|Bubble Beam|Octazooka|Powder Snow|Frost Breath|Freeze-Dry|Dragon Breath|Dragon Rage|Smog|Clear Smog|Acid|Acid Spray|
            Mud-Slap|Mud Shot|Struggle Bug|String Shot|Sand Attack|Toxic|Poison Gas|Toxic Thread|Venom Drench|Make It Rain
            """,
        ["torrent"] = "Flamethrower|Hydro Pump|Scald|Water Spout|Steam Eruption|Hydro Steam|Apple Acid|Belch",
        ["shots"] = """
            Bullet Seed|Pin Missile|Spike Cannon|Icicle Spear|Ice Shard|Twineedle|Poison Sting|Water Shuriken|Bone Club|Bonemerang|Bone Rush|Pay Day|Swift|Barrage|
            Thousand Arrows|Dragon Darts|Barb Barrage|Attack Order|Spirit Shackle|Infestation|Meteor Assault|Snipe Shot|Magical Leaf|Anchor Shot|Gear Grind|
            Ivy Cudgel|Fling|Present|Trump Card
            """,
        ["cutter"] = "Air Slash|Air Cutter|Razor Wind|Psycho Cut|Aqua Cutter|Tachyon Cutter|Vacuum Wave",
        ["orb"] = "Gunk Shot|Natural Gift|Volt Switch|Stored Power|Psyshock",
        ["beam"] = """
            Solar Beam|Hyper Beam|Ice Beam|Aurora Beam|Psybeam|Signal Beam|Flash Cannon|Charge Beam|Moongeist Beam|Eternabeam|Dynamax Cannon|Dragon Pulse|
            Fickle Beam|Twin Beam|Techno Blast|Prismatic Laser|Photon Geyser|Luster Purge|Fleur Cannon|Armor Cannon|Core Enforcer|Origin Pulse|Dragon Energy|
            Electro Shot|Mirror Shot|Power Gem|Revelation Dance
            """,
        ["voice"] = """
            Hyper Voice|Round|Echoed Voice|Uproar|Snore|Boomburst|Relic Song|Disarming Voice|Bug Buzz|Overdrive|Clanging Scales|Torch Song|Chatter|Snarl|
            Sonic Boom|Sparkling Aria|Astonish|Roar of Time|Growl|Screech|Metal Sound|Noble Roar|Confide|Parting Shot|Supersonic
            """,
        ["drain"] = "Absorb|Mega Drain|Giga Drain|Leech Life|Draining Kiss|Dream Eater|Oblivion Wing|Matcha Gotcha|Leech Seed",
        ["spark"] = "Thunder Shock|Thunder Wave|Shock Wave|Electroweb|Parabolic Charge",
        ["thunder"] = "Thunderbolt|Thunder|Discharge|Thunder Cage|Wildbolt Storm|Rising Voltage|Thunderclap",
        ["rings"] = """
            Confusion|Psychic|Extrasensory|Psywave|Future Sight|Synchronoise|Mirror Coat|Psystrike|Psycho Boost|Mystical Power|Expanding Force|Lumina Crash|
            Hyperspace Hole
            """,
        ["gloom"] = "Dark Pulse|Night Daze|Night Shade|Hex|Last Respects|Ruination|Malignant Chain|Dark Void",
        ["leaves"] = "Razor Leaf|Leaf Storm|Leafage|Petal Dance|Flower Trick|Fiery Dance|Feather Dance",
        ["wind"] = """
            Gust|Whirlwind|Twister|Hurricane|Fire Spin|Heat Wave|Magma Storm|Sand Tomb|Whirlpool|Leaf Tornado|Petal Blizzard|Silver Wind|Ominous Wind|Fairy Wind|
            Icy Wind|Blizzard|Glaciate|Aeroblast|Bleakwind Storm|Sandsear Storm|Springtide Storm
            """,
        ["wave"] = "Surf|Muddy Water|Brine|Sludge Wave",
        ["blast"] = "Flame Burst|Metal Burst|Smokescreen",
        ["bigBlast"] = "Explosion|Self-Destruct|Mind Blown|Shell Trap|Final Gambit|Doom Desire|Seed Flare",
        ["gleam"] = "Dazzling Gleam|Judgment|Tera Starstorm|Nature’s Madness|Flash",
        ["freeze"] = "Sheer Cold",
        ["fireBlast"] = "Fire Blast",
        ["inferno"] = "Overheat|Eruption|Inferno|Blue Flare|Fusion Flare|Burn Up|Searing Shot|Lava Plume|Sacred Fire|Raging Fury",

        // 변화 기술: 상대에게
        ["hypno"] = "Hypnosis|Kinesis|Eerie Impulse",
        ["wisps"] = "Will-O-Wisp|Confuse Ray",
        ["powder"] = "Poison Powder|Sleep Powder|Stun Spore|Spore|Cotton Spore|Sweet Scent|Magic Powder|Rage Powder",
        ["notes"] = "Sing|Grass Whistle|Perish Song",
        ["hearts"] = "Charm|Attract|Captivate|Lovely Kiss|Sweet Kiss|Baby-Doll Eyes|Fake Tears|Tearful Look|Decorate",
        ["glint"] = "Leer|Scary Face|Glare|Mean Look|Tickle|Play Nice|Tail Whip",
    });

    // 변화 기술 가운데 쓰는 쪽에 보이는 것 (능력치 화살표는 따로 나옵니다)
    private static readonly Dictionary<string, string> OwnScenes = ByMove(new()
    {
        ["heal"] = """
            Recover|Roost|Synthesis|Moonlight|Morning Sun|Wish|Rest|Slack Off|Soft-Boiled|Milk Drink|Heal Order|Heal Bell|Shore Up|Life Dew|Healing Wish|Aqua Ring|
            Ingrain|Aromatherapy|Jungle Healing|Lunar Blessing|Swallow
            """,
        ["guard"] = """
            Protect|Detect|Endure|Light Screen|Reflect|Aurora Veil|Safeguard|Mist|Wide Guard|Quick Guard|King’s Shield|Spiky Shield|Baneful Bunker|Withdraw|
            Iron Defense|Harden|Barrier|Acid Armor|Cotton Guard|Defend Order|Defense Curl|Magnetic Flux|Cosmic Power|Substitute
            """,
        ["aroma"] = "Aromatic Mist",
    });

    // 자기 능력을 올리는 변화 기술: 기술마다 다른 장면(wwwroot/js/battle-boosts.js)과 그동안 재생할 모션.
    // IDLE은 제자리에 서 있고, 커지거나 뛰어오르는 움직임은 장면이 직접 그립니다.
    private static readonly Dictionary<string, (string Scene, int Motion)> Boosts = new()
    {
        ["Swords Dance"] = ("swordsDance", PokemonAnim.ROTATE),
        ["Double Team"] = ("doubleTeam", PokemonAnim.IDLE),
        ["Minimize"] = ("minimize", PokemonAnim.IDLE),
        ["Growth"] = ("growth", PokemonAnim.IDLE),
        ["Howl"] = ("howl", PokemonAnim.SHOOT),
        ["Work Up"] = ("workUp", PokemonAnim.IDLE),
        ["Sharpen"] = ("sharpen", PokemonAnim.IDLE),
        ["Stuff Cheeks"] = ("stuffCheeks", PokemonAnim.IDLE),
        ["Quiver Dance"] = ("quiverDance", PokemonAnim.ROTATE),
        ["Tail Glow"] = ("tailGlow", PokemonAnim.IDLE),
        ["Agility"] = ("agility", PokemonAnim.WALK),
        ["Amnesia"] = ("amnesia", PokemonAnim.IDLE),
        ["Calm Mind"] = ("calmMind", PokemonAnim.IDLE),
        ["Meditate"] = ("meditate", PokemonAnim.IDLE),
        ["Coil"] = ("coil", PokemonAnim.IDLE),
        ["Nasty Plot"] = ("nastyPlot", PokemonAnim.IDLE),
        ["Hone Claws"] = ("honeClaws", PokemonAnim.ATTACK),
        ["Rototiller"] = ("rototiller", PokemonAnim.IDLE),
        ["Bulk Up"] = ("bulkUp", PokemonAnim.IDLE),
        ["No Retreat"] = ("noRetreat", PokemonAnim.IDLE),
        ["Rock Polish"] = ("rockPolish", PokemonAnim.IDLE),
        ["Charge"] = ("chargeUp", PokemonAnim.CHARGE),
        ["Dragon Dance"] = ("dragonDance", PokemonAnim.ROTATE),
        ["Clangorous Soul"] = ("clangorousSoul", PokemonAnim.IDLE),
        ["Autotomize"] = ("autotomize", PokemonAnim.IDLE),
        ["Shift Gear"] = ("shiftGear", PokemonAnim.IDLE),
        ["Gear Up"] = ("gearUp", PokemonAnim.IDLE),
        ["Geomancy"] = ("geomancy", PokemonAnim.IDLE),
    };

    private static Dictionary<string, string> ByMove(Dictionary<string, string> groups) =>
        groups.SelectMany(g => g.Value.Split('|', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Select(move => (move, g.Key)))
            .ToDictionary(p => p.move, p => p.Key);

    // 이름표에 없는 특수 기술과 상태이상 기술: 타입에 어울리는 장면
    private static string SceneForType(PokemonType type) => type switch
    {
        PokemonType.Fire or PokemonType.Water or PokemonType.Ice => "stream",
        PokemonType.Electric => "thunder",
        PokemonType.Grass => "leaves",
        PokemonType.Psychic => "rings",
        PokemonType.Dark => "gloom",
        PokemonType.Flying => "wind",
        PokemonType.Dragon or PokemonType.Steel => "beam",
        PokemonType.Ground => "quake",
        PokemonType.Rock => "rocks",
        _ => "orb",
    };

    // 제자리에서 쏘아 보내는 장면 (물리 기술이라도 때리는 모션 대신 쏘는 모션을 씁니다)
    private static readonly HashSet<string> Ranged = ["stream", "torrent", "shots", "cutter", "orb", "beam", "voice", "leaves", "wave", "wind", "gloom", "inferno"];

    [GeneratedRegex(@"\b(Ball|Bomb|Sphere|Orb|Cannon|Blast|Pulse|Puff)\b")]
    private static partial Regex OrbWords();

    // hits: 이번에 몇 번 때리는지 (연속 공격은 연속 모션)
    public static MoveLook For(SkillInfo skill, int hits = 1)
    {
        string name = skill.NameEn ?? "";
        if (skill.Category == SkillCategory.Status)
        {
            if (Boosts.TryGetValue(name, out var boost)) return new(boost.Scene, Motion: boost.Motion, OnUser: true, WithScene: true);
            if (OwnScenes.TryGetValue(name, out var own)) return new(own, Motion: PokemonAnim.ROTATE, OnUser: true);
            string foe = Scenes.GetValueOrDefault(name) ?? (skill.Ailment != SkillAilment.None ? SceneForType(skill.Type) : "");
            return new(foe, Motion: PokemonAnim.ROTATE);
        }

        string dash = Dashes.GetValueOrDefault(name, "");
        bool special = skill.Category == SkillCategory.Special;
        string scene = Scenes.GetValueOrDefault(name) ?? (dash != "" ? "hit" : OrbWords().IsMatch(name) ? "orb" : special ? SceneForType(skill.Type) : "hit");
        // 공격 모션은 포켓몬마다 달라서(리자몽은 돌면서 꼬리로 침) 달려가 부딪히는 기술에는 걷기·뛰기·돌기 모션을 씁니다.
        int motion = dash switch
        {
            "leap" => PokemonAnim.HOP,
            "spin" => PokemonAnim.ROTATE,
            not "" => PokemonAnim.WALK,
            _ => hits > 1 ? PokemonAnim.DOUBLE
                : scene == "whip" ? PokemonAnim.SWING
                : special || Ranged.Contains(scene) ? PokemonAnim.SHOOT
                : PokemonAnim.ATTACK,
        };
        return new(scene, dash, motion);
    }
}
