# TamaPoke Web

브라우저에서 포켓몬을 키우는 다마고치 팬 게임입니다. 설치 없이 PC와 휴대폰에서 바로 할 수 있어요.
Windows 데스크톱 펫 [TamaPoke_PC](https://github.com/gomdolit-jeong/TamaPoke_PC)의 웹 버전입니다.

**▶ 플레이: https://tamapoke.gomdolit.com/** (예전 주소 https://gomdolit-jeong.github.io/TamaPoke_Web/ 도 계속 열려요)

**💻 PC 오프라인 버전(Windows): https://github.com/gomdolit-jeong/TamaPoke_PC/releases/latest** (인터넷 없이 바탕화면에서 키우는 데스크톱 펫)

> 비공식 비상업 팬 프로젝트입니다. Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company와 관련이 없고 승인을 받지 않았습니다.

## 주요 기능

- **돌보기:** 알에서 부화시켜 밥 주기, 놀아 주기, 재우기, 씻기기로 키웁니다. 돌본 만큼 진화하고, 시간이 지나면 작별의 순간도 찾아옵니다.
- **미니게임:** 공놀이, 받기, 기억력, 청소 게임이 있습니다.
- **배틀과 포획:** 야생 포켓몬과 턴제 배틀을 하고, 잡아서 최대 6마리 파티를 꾸립니다.
- **체육관 64곳:** 지방별 관장에게 도전해 배지를 모읍니다.
- **트레이너 대전:** 구글로 로그인하면 다른 사람이 등록한 포켓몬과 각자 키운 레벨 그대로(최대 100) 싸우고, 주간 순위표에서 점수를 겨룹니다. 상대 포켓몬은 컴퓨터가 조종합니다. 컴퓨터 트레이너 8명도 있어서 다른 사람이 없어도 할 수 있습니다.
- **서바이벌과 디펜스:** 몰려오는 포켓몬 사이에서 버티는 서바이벌과, 길목에 포켓몬을 놓아 웨이브를 막는 로그라이크 디펜스가 있습니다.
- **순위와 등급:** 대전, 서바이벌, 디펜스마다 이번 주와 역대 순위표가 있습니다. 점수에 따라 몬스터볼급부터 마스터볼급까지 테두리가 바뀌고, 한 주에 등급마다 한 번 보상을 받습니다.
- **메가진화:** 배지 8개로 메가링을 얻고, 메가스톤 조각을 모아 전투에서 메가진화합니다.
- **2.5D 산책:** 파티 포켓몬이 들판을 돌아다니고 풀숲에서 아이템을 찾아옵니다. 화면을 돌리고 확대하고 옮길 수 있습니다.
- **이로치와 특수 폼:** 색이 다른 포켓몬과 지방 폼이 나옵니다.
- **세이브:** 게스트는 브라우저에 저장하고, 구글로 로그인하면 계정 세이브를 다른 기기에서 이어서 합니다. 두 세이브는 따로 관리됩니다.
- **그 밖에:** 도감, 가방, 프로필, 한국어와 영어, 브라우저 알림, 세이브 내보내기와 가져오기를 지원합니다.

## PC판과 다른 점

브라우저의 한계로 바탕화면 산책, 항상 위 고정, 트레이 메뉴는 없습니다. 산책은 브라우저 창 안에서 하고, 시간은 PC판처럼 게임을 켜 둔 동안에만 흐릅니다.

## 기술

- [Blazor WebAssembly](https://learn.microsoft.com/aspnet/core/blazor/) (.NET 9), 서버 없는 정적 사이트
- [GitHub Pages](https://pages.github.com/)와 GitHub Actions 자동 배포
- [Firebase](https://firebase.google.com/) Authentication, Cloud Firestore (구글 로그인 세이브)

`cloud.js`의 Firebase `apiKey`는 웹 앱에 원래 공개되는 식별값입니다. 세이브는 Firestore 보안 규칙으로 보호하여 본인 계정의 문서만 읽고 쓸 수 있습니다. 대전, 서바이벌, 디펜스 순위표는 시작 화면에 보여 주려고 로그인하지 않아도 읽을 수 있고(한 번에 100명까지), 쓰기는 본인 기록만 되며 점수 변화 폭과 점수 계산도 규칙에서 확인합니다. 규칙 전체는 [`firestore.rules`](./firestore.rules)에 있고, Firebase 콘솔에 붙여 넣어 게시합니다.

## 개발

[.NET 9 SDK](https://dotnet.microsoft.com/download)가 필요합니다.

```bash
dotnet run --project TamaPoke.Web
```

`main`에 푸시하면 GitHub Actions가 빌드해서 GitHub Pages에 배포합니다.

### 로컬 테스트 (Debug 빌드 전용)

배포되는 Release 빌드에는 들어가지 않습니다.

- 세이브가 비어 있으면 Lv.100 포켓몬 6마리, 메가링과 모든 메가스톤을 가진 테스트 세이브로 시작합니다.
- 다른 세이브가 있어도 게스트 상태의 **설정 → 테스트 세이브 불러오기**로 바꿀 수 있습니다.
- 알에서는 항상 파이리가 부화합니다. 배포판은 무작위입니다.

### 데이터 만들기

`wwwroot`의 게임 데이터와 풍경 그림, 도트 아이콘은 `tools`의 스크립트로 만듭니다.

```bash
python tools/make_pokemon_data.py <PC판 Data/pokemon_data.json>   # 포켓몬 데이터
python tools/make_skill_data.py <PC판 Data 폴더>                   # 기술 데이터
python tools/make_form_data.py <SpriteCollab tracker.json>         # 폼 목록
python tools/make_walk_scene.py                                    # 산책의 먼 산, 언덕, 절벽, 구름
node tools/make_walk_art.mjs                                       # 산책의 나무, 꽃, 바위와 풀밭
node tools/make_icons.mjs                                          # 이모지 대신 나오는 도트 아이콘 (글꼴)
```

### 새 포켓몬 그림 (자동)

매주 월요일 새벽에 GitHub Actions([check-sprites.yml](.github/workflows/check-sprites.yml))가 SpriteCollab에 새로 올라온 포켓몬과 고쳐진 그림을 찾습니다. 검사를 통과하면 `main`에 커밋해서 배포하고, 무엇이 들어갔는지 이슈로 알립니다. 지금 쓰는 그림이 빠지거나 깨졌으면 넣지 않고, 작업이 실패했을 때와 마찬가지로 이슈를 열어 둡니다.

```bash
python tools/update_sprites.py           # 넣을 것이 있는지 확인만
python tools/update_sprites.py --apply   # 검사하고 게임 데이터까지 고침
```

- 새 포켓몬은 도감 번호 1025번까지만 넣습니다. 그 뒤는 이름, 능력치, 기술 데이터가 필요해서 이슈로만 알립니다.
- 폼 목록은 더하기만 합니다. `make_form_data.py`로 통째로 다시 만들면 원본이 잠시 미완성으로 표시한 모습이 빠지니 주의하세요.
- 저장소에 60일 동안 아무 활동이 없으면 GitHub가 예약 실행을 끕니다. Actions 탭에서 다시 켤 수 있습니다.

## 참고한 오픈소스 프로젝트

이 프로젝트는 [TamaPoke_PC](https://github.com/gomdolit-jeong/TamaPoke_PC)를 웹으로 옮긴 것입니다. PC판은 아래의 임베디드/웹 기반 `TamaPoke` 프로젝트들의 게임 루프, 기획, 아이디어를 참고해 만들었습니다.

- [socquique/TamaPoke](https://github.com/socquique/TamaPoke): 원본 펌웨어와 기본 다마고치 구조
- [ShadowEnemyx/TamaPoke (Expanded Update)](https://github.com/ShadowEnemyx/TamaPoke/tree/tamapoke-expanded-update): 확장 기능과 콘텐츠
- [DylanPDao/TamaPoke](https://github.com/DylanPDao/TamaPoke): 배틀과 추가 시스템 아이디어

## Credits

- **Sprites:** [PMDCollab/SpriteCollab](https://github.com/PMDCollab/SpriteCollab) 기여자들의 작업물이며, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)에 따라 비상업적 목적으로만 사용합니다.
- **Game Data:** 포켓몬 이름, 종족값, 진화, 기술, 메가진화 데이터는 [PokéAPI](https://pokeapi.co/) ([PokeAPI/api-data](https://github.com/PokeAPI/api-data), BSD-3-Clause)를 바탕으로 만들었습니다.
- **Badge Images:** 공식 배지 디자인(The Pokémon Company / Nintendo / Game Freak)을 바탕으로 이 프로젝트용으로 직접 그린 32×32 도트 그림입니다. (`tools/badges.txt`)
- **Survival Moves:** `TamaPoke.Web/wwwroot/data/survival_moves.json`(포켓몬마다 자주 쓰는 기술)은 Pokémon Showdown 랜덤 배틀 세트를 모은 [pkmn/randbats](https://github.com/pkmn/randbats)를 `tools/make_survival_moves.py`로 정리했습니다. Copyright (c) 2020-2024 pkmn contributors, [MIT License](./TamaPoke.Web/wwwroot/data/survival_moves.LICENSE.txt).
- **Abilities:** `TamaPoke.Web/wwwroot/data/abilities.json`(포켓몬별 특성과 특성 이름)은 [PokeAPI](https://github.com/PokeAPI/pokeapi) 데이터(BSD-3-Clause)를 `tools/make_ability_data.py`로 정리했습니다. 서바이벌에서 특성 효과에 씁니다.

## 라이선스

- **소스 코드:** [MIT](./LICENSE). MIT 라이선스는 소스 코드에만 적용됩니다.
- **이미지와 데이터:** 스프라이트, 체육관 배지, 포켓몬 이름과 데이터는 각 원저작자에게 권리가 있으며(위 Credits 참고) MIT 라이선스 대상이 **아닙니다**. **비상업적 용도로만** 사용할 수 있습니다.
- Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. 이 프로젝트는 비공식 팬 프로젝트이며, 위 회사들과 관련이 없고 승인을 받지 않았습니다.

---

## English

A Tamagotchi-style virtual pet fan game you can play in your browser, on desktop or mobile, with nothing to install. It is the web version of the Windows desktop pet [TamaPoke_PC](https://github.com/gomdolit-jeong/TamaPoke_PC).

**▶ Play: https://tamapoke.gomdolit.com/** (the old address https://gomdolit-jeong.github.io/TamaPoke_Web/ still works)

Hatch and raise your Pokémon, play mini-games, battle and catch wild Pokémon, challenge 64 gyms, Mega Evolve, and take your party for a walk in a rotatable 2.5D field. Play as a guest with a save in your browser, or sign in with Google to continue on other devices. Available in Korean and English.

TamaPoke PC, which this project ports to the web, drew its game loops, planning and ideas from [socquique/TamaPoke](https://github.com/socquique/TamaPoke), [ShadowEnemyx/TamaPoke (Expanded Update)](https://github.com/ShadowEnemyx/TamaPoke/tree/tamapoke-expanded-update) and [DylanPDao/TamaPoke](https://github.com/DylanPDao/TamaPoke).

This is an unofficial, non-commercial fan project, not affiliated with or endorsed by Nintendo, Creatures Inc., GAME FREAK inc. or The Pokémon Company. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc.

The MIT license covers the source code only. Sprites ([PMDCollab/SpriteCollab](https://github.com/PMDCollab/SpriteCollab), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)), gym badges and Pokémon data belong to their respective owners and may be used for non-commercial purposes only. Survival signature moves (`TamaPoke.Web/wwwroot/data/survival_moves.json`) are based on [pkmn/randbats](https://github.com/pkmn/randbats) (Copyright (c) 2020-2024 pkmn contributors, [MIT License](./TamaPoke.Web/wwwroot/data/survival_moves.LICENSE.txt)).
