# 조사 기록

같은 내용을 다시 조사하지 않도록 핵심만 날짜와 함께 적어 둡니다.

## 2026-12-01 서바이벌 기술 효과: pixelfx 새 효과, 외부 픽셀아트 효과 에셋

### pixelfx (지금 쓰는 효과 라이브러리, MIT)

- 고정 커밋 `044e12a`(tools/make_pfx_sheets.js의 REV) 뒤로 원본 저장소(patch-gg/pixelfx)에는 README 링크 커밋 1개만 있음. 새 효과와 새 릴리스 없음.
- 원본에는 효과가 244개 있고 지금 쓰는 건 56개. 안 쓴 188개 중 포켓몬 기술에 맞을 만한 것:
  - 물: `water/wave-crash`(파도타기, 지금은 물줄기 5개로 흉내 냄), `water/geyser`, `water/bubbles`
  - 불: `fire/fire-tornado`(불꽃소용돌이), `fire/flame-pillar`, `fire/meteor`
  - 얼음: `ice/icicle-fall`(고드름떨구기), `ice/blizzard-vortex`(눈보라), `ice/ice-spikes`, `ice/ice-shatter`
  - 전기: `lightning/ball-lightning`, `lightning/plasma-ball`, `lightning/spark-arc`, `lightning/storm-cloud`
  - 풀·땅·바위·독: `nature/vine-whip`(덩굴채찍), `nature/earth-spike`(스톤에지류), `nature/boulder`(바위떨구기류), `nature/quake`, `nature/poison-cloud`(독가스), `nature/acid-splash`, `nature/tornado`
  - 고스트·악: `shadow/void-orb`(섀도볼), `shadow/shadow-tendrils`, `shadow/curse`, `shadow/soul-drain`
  - 에스퍼·페어리·비행: `arcane/star-fall`, `arcane/arcane-beam`, `holy/feather-burst`, `holy/heal`
  - 상태 표시: `status/frozen`, `status/poisoned`, `status/slowed`, `status/petrified`
- 같은 라이선스(MIT)라 바로 쓸 수 있음. 추가 방법: tools/make_pfx_sheets.js 목록, pfx-runtime.js SPECS, SurvivalRules.FxFor에 넣기.

### 외부 픽셀아트 효과 에셋 (agy 조사, 라이선스는 내려받을 때 다시 확인할 것)

이 저장소는 공개 GitHub에 PNG를 올리므로 "재배포 허용" 여부가 핵심.

| 출처 | 라이선스(조사 결과) | 공개 저장소에 PNG 올리기 |
|---|---|---|
| Foozle Pixel Magic Effects (itch.io, 32×32, 10종) | CC0 | 가능 |
| CodeManu Free Pixel Effects Pack / Free VFX Asset Pack (itch.io) | Public Domain 또는 CC-BY 4.0 (표기 엇갈림, 확인 필요) | 가능 (크레딧 표기 권장) |
| OpenGameArt CC0 팩 (Elemental Spheres, Bullet Collection 2 등) | CC0 | 가능 |
| Kenney 파티클 팩 | CC0 | 가능 (픽셀 느낌은 팩마다 다름) |
| Tuxemon 기술 효과 | CC-BY-SA (버전은 파일마다 확인) | 가능 (CC-BY-SA 유지, 저작자 표기) |
| BDragon1727 (itch.io, 16/32/64px, 종류 많음) | 자체 라이선스: 비영리 무료, 재배포 금지 | 불가 (허가 필요) |
| Pimen 마법 효과 (불·얼음·번개·어둠) | 자체 라이선스: 무료, 재배포 금지 | 불가 (허가 필요) |
| XYEzawr Free Pixel Effects Pack | 자체 라이선스: 무료, 재배포 금지 | 불가 (허가 필요) |
| Pokémon Showdown fx 이미지, PMD 게임 기술 효과 추출 | 오픈 라이선스 없음 (닌텐도 등 저작권) | 불가 |
| Pokémon Essentials 기술 애니메이션 팩 | 비영리 팬게임 전용, 기여자 크레딧, RPG Maker RTP 섞임 가능 | 위험 |
| PokéRogue assets (battle-anims) | 파일마다 AGPL-3.0 / CC-BY-NC-SA 4.0 | 조건부 (카피레프트 전파, 원작 IP 섞임) |

- 퀄리티와 종류는 BDragon1727·Pimen이 가장 포켓몬 기술에 잘 맞지만, 재배포 금지라 쓰려면 제작자 허가를 받거나 PNG를 공개 저장소 밖에 둬야 함.
- 확인 못 한 것: 각 팩의 정확한 프레임 크기, CodeManu의 최신 라이선스 표기. 내려받은 zip 안의 LICENSE로 최종 확인할 것.

### 적용 결과 (2026-12-01)

- 파도타기류: pixelfx `water/wave-crash`는 옆에서 본 한 방향 그림이라 쓰지 않고, 같은 도구로 위에서 본 파도 `water/surf-wave`를 직접 만들어 씀 (`s_surf`).
- 서바이벌 전용 효과 5개 추가 (`SurvivalRules.SurvivalFxFor`, 배틀은 그대로):
  `b_void`(shadow/void-orb, 섀도볼·악의파동), `b_blizzard`(ice/blizzard-vortex, 눈보라 등), `b_twister`(nature/tornado, 폭풍 등),
  `a_poison`(nature/poison-cloud, 독 공격 오라), `sl_vine`(nature/vine-whip, 파워휩 등).
- 뺀 것: `star-fall`(맞는 기술 없음), `boulder`·`quake`·`thorns`(옆에서 본 한 방향 그림), `flame-pillar`(5초로 너무 김).
- 추가 2차: `n_psy`(explosions/implosion, 사이코키네시스 등 에스퍼·페어리 충격파), 독·풀 폭탄류 탄(오물폭탄·더스트슈트·에너지볼·씨폭탄)은 기존 마법 구슬 `o_arcane`을 탄으로.
  뺀 것: `electrified`(캐릭터 윤곽까지 그려짐), `smite`·`magic-circle-cast`(길고 기술과 안 맞음).

## 2026-12-01 서바이벌 규칙·난이도: 다른 서바이벌류 게임 비교 (agy 조사 + 코드 확인)

### 다른 게임의 난이도 방식 (agy 조사, 수치 일부는 출처마다 다름)

| 게임 | 런 길이 | 난이도 단계 | 특징 |
|---|---|---|---|
| Vampire Survivors | 30분 (Hurry 15분) | Curse(적 체력·속도·수 증가, 상한 없음), Hyper, Inverse, Endless | 진화는 10분 뒤 상자부터, 30분에 사신으로 강제 종료, 풀업 뒤 Limit Break(무기 스탯 계속 강화) |
| Brotato | 20웨이브 | Danger 0~5: D3 적 체력·공격 +12%, D4 +26%, D5 +40% + 보스 2마리 | 모든 단계에서 적 이동 속도는 그대로 (피할 수 있게) |
| Halls of Torment | 30분 | Agony(잘할수록 오름), Torment(유물 1개당 체력 ×1.11, 속도 +1.5%) | 속도 증가를 아주 작게 둠 |
| 20 Minutes Till Dawn | 20분 (빠른 판 10분) | Darkness 1~15: 단계마다 규칙 1개씩 (적 수 +25%, 엘리트 빨리, 선택지 5→4, 경험치 -15% 등) | 숫자만이 아니라 규칙이 달라짐 |
| HoloCure | 20분 | Normal/Hard, Halu(스스로 거는 위험, 대신 코인) | 무한 30분에 강제 종료, 무기 2개 합치기(콜라보) |
| Soulstone Survivors | 10~15분 | Curse I~VI: 회복량 감소, 엘리트·보스 동시 등장 +1 등 | 무한 모드에서 회복 효율을 줄여 영원히 버티기를 막음 |
| DRG: Survivor | 20~30분 (5층) | Hazard 1~5 (정확한 수치 공개 안 됨) | 짧은 층으로 나눠 긴장과 휴식 반복 |
| Magic Survival (모바일) | 25분 | 스테이지 단계 | 2.5~5분마다 보스 웨이브, 앱을 내렸다 와도 이어하기 |

### 우리 게임과 비교 (코드로 확인한 것)

- 이미 해결돼 있음 (agy 우려가 맞지 않음): 무한 모드는 시간 난이도가 10분 값에서 멈추고 10분마다 배수만 올라감(diffMinutes), 합체한 두 기술은 둘 다 공격(×1.2씩),
  풀업 전에도 회복 있음(열매 25%, 상자 10~30%), 경험치 사탕 합치기 있음.
- 순위표: 점수 = 버틴 시간 × 100000 + KO, 저주 단계는 점수에 반영 안 됨 (cloud.js orderBy score). 저주를 올리면 더 빨리 죽어서 순위에서 손해만 봄.
- 적 속도: 내 포켓몬 62 + 스피드×0.18 (보통 70~80, 신속 강화 Lv.5면 ×1.4). 적 30 + 스피드×0.22(32~60) × (1.15 + 0.07×분) × 저주(1+0.03×단계).
  10분에 보통 적(스피드 70) 약 84, 빠른 적 최대 111, 저주 5면 97/128 → 신속 강화 없이는 대부분의 적이 나보다 빠름. Brotato·HoT는 속도를 거의 안 올림.
- 마지막 보스가 8분이라 10분 클리어 순간에 마무리 사건이 없음.
- 저주 단계는 숫자만 오름 (20MTD·Soulstone처럼 단계마다 새 규칙이 없음), 저주에 따른 보상은 경험치 +10%/단계뿐.
- 풀업 뒤 레벨업은 35% 회복만 (VS는 Limit Break로 계속 강해짐).
- 모바일: 탭을 내리면 일시정지는 되지만, 새로고침되면 판이 사라짐. 적 최대 320마리는 휴대폰에서 확인 안 함.

### 해 볼 만한 것 (우선순위)

1. 순위표에 저주 반영: 저주 단계별 점수 배수 또는 저주별 순위표. 지금은 높은 난이도가 순위에서 손해.
2. 후반 적 속도 상한: 보통 적은 내 기본 속도 근처에서 멈추고, 압박은 돌격형 적·습격으로. 봇 시뮬레이션으로 클리어율 다시 맞춰야 함.
3. 9~10분 마지막 보스: 10분 클리어에 마무리 사건.
4. 저주 단계마다 규칙 1개 (엘리트 주기 단축, 보스 호위대, 회복량 감소 등) + 저주 클리어 보상(칭호·이로치 등).
5. 풀업 뒤 레벨업: 35% 회복 대신 작은 강화(위력 +5% 등)와 회복 중 고르기, 무한 모드에서 회복 효율 감소.
6. 모바일: 판 이어하기(새로고침 대비), 휴대폰에서 적 수·성능 확인.

### 적용: 순위표에 저주 반영 (2026-12-01)

- 순위 점수 = 버틴 초 × (5 + 저주) × 100000 + KO (저주 1단계마다 버틴 시간 +20%, 저주 5는 2배). SurvivalRules.RankScore, firestore.rules rankScore, survival.js drawRival.
- 근거 (봇, 파이리, 저주마다 8판, 무한 모드 최대 30분): 버틴 시간 중간값 저주 0: 13:40, 1: 10:52, 3: 8:45, 5: 8:08 (10분 클리어 8/8, 7/8, 1/8, 0/8).
  저주 0과 같아지는 배수는 1.26 / 1.56 / 1.68 → +20%면 저주 1~3은 비슷, 5는 조금 유리.
- 이 봇에서는 저주 3 클리어가 1/8로, 예전 기록(약 70%)보다 훨씬 어려움. 봇·기술 구성이 달라서일 수 있어 난이도 조절 때 다시 볼 것.
