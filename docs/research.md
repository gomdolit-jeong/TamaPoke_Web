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
