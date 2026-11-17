# levels.json 生成报告

- seed: 20261117
- 生成时间口径：纯确定性（无时间戳），重跑字节级一致

| 关 | 池量 | K(公式/实际) | 期望掉落字 | 文档公式需求 | 开局感知需求 | 开局成语 | 地图 | 重试 |
|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 2/2 | 6.5 | 9.2 ⚠ | 0 | GY04+GY02 | M1 scale=1 mirror=false | 1 |
| 2 | 7 | 2/2 | 7.2 | 9.2 ⚠ | 0 | LX02+LX01 | M1 scale=0.85 mirror=true | 1 |
| 3 | 7 | 2/2 | 7.9 | 9.2 ⚠ | 0 | GY01+GY03 | M1 scale=1.15 mirror=false | 1 |
| 4 | 8 | 2/2 | 8.6 | 9.2 ⚠ | 0 | JK01+GY05 | M1 scale=1 mirror=true | 1 |
| 5 | 11 | 2/2 | 10.3 | 9.2 | 0 | HML03+HML01 | M2 scale=0.85 mirror=false | 1 |
| 6 | 13 | 2/2 | 11 | 9.2 | 0 | ZYU02+ZYU01 | M2 scale=1.15 mirror=true | 1 |
| 7 | 13 | 2/2 | 11.7 | 9.2 | 2 | GY02+GY04 | M2 scale=1 mirror=false | 1 |
| 8 | 15 | 3/3 | 12.4 | 13.8 ⚠ | 2 | GY04+SB02 | M2 scale=0.85 mirror=true | 1 |
| 9 | 16 | 3/3 | 13.1 | 13.8 ⚠ | 2 | SB01+GY03 | M2 scale=1.15 mirror=false | 1 |
| 10 | 18 | 3/3 | 14.8 | 13.8 | 6 | HZ02+ZYU02 | M3 scale=1 mirror=true | 1 |
| 11 | 22 | 3/3 | 15.5 | 13.8 | 3 | GY01+GY05 | M3 scale=0.85 mirror=false | 1 |
| 12 | 23 | 3/3 | 16.2 | 13.8 | 2 | LM04+LM02 | M3 scale=1.15 mirror=true | 1 |
| 13 | 40 | 3/3 | 16.9 | 13.8 | 2 | HZ01+LM03 | M3 scale=1 mirror=false | 1 |
| 14 | 40 | 3/3 | 17.6 | 13.8 | 2 | LM01+GY04 | M3 scale=0.85 mirror=true | 1 |
| 15 | 40 | 4/4 | 19.3 | 18.4 | 6 | ZYU01+LP01 | M4 scale=1.15 mirror=false | 1 |
| 16 | 44 | 4/4 | 20 | 18.4 | 12 | YF01+YF04 | M4 scale=1 mirror=true | 1 |
| 17 | 47 | 4/4 | 20.7 | 18.4 | 6 | ZYN02+YF04 | M4 scale=0.85 mirror=false | 1 |
| 18 | 51 | 4/4 | 21.4 | 18.4 | 13 | ZF01+YF02 | M4 scale=1.15 mirror=true | 1 |
| 19 | 54 | 4/4 | 22.1 | 18.4 | 13 | YF02+GY03 | M5 scale=1 mirror=false | 1 |
| 20 | 61 | 4/4 | 23.8 | 18.4 | 5 | CC03+GY01 | M5 scale=0.85 mirror=true | 1 |
| 21 | 68 | 4/4 | 24.5 | 18.4 | 14 | ZF01+HX03 | M5 scale=1.15 mirror=false | 1 |
| 22 | 72 | 5/5 | 25.2 | 23 | 14 | HX01+HX03 | M6 scale=1 mirror=true | 1 |
| 23 | 79 | 5/5 | 25.9 | 23 | 14 | GY04+GY03 | M6 scale=0.85 mirror=false | 1 |
| 24 | 79 | 5/5 | 26.6 | 23 | 13 | XY02+XY06 | M6 scale=1.15 mirror=true | 1 |
| 25 | 86 | 5/5 | 28.3 | 23 | 19 | GY04+ZG06 | M7 scale=1 mirror=false | 1 |
| 26 | 86 | 5/5 | 29 | 23 | 14 | ZG06+GY03 | M7 scale=0.85 mirror=true | 1 |
| 27 | 86 | 5/5 | 29.7 | 23 | 14 | XY01+ZG04 | M7 scale=1.15 mirror=false | 1 |
| 28 | 86 | 5/5 | 30.4 | 23 | 10 | ZG03+ZG07 | M8 scale=1 mirror=true | 1 |
| 29 | 86 | 6/6 | 31.1 | 27.6 | 14 | XY03+ZG02 | M8 scale=0.85 mirror=false | 1 |
| 30 | 86 | 6/6 | 32.8 | 27.6 | 21 | GY02+XY01 | M8 scale=1.15 mirror=true | 1 |

> 文档字面公式（expectedDrops ≥ K×4×1.15）未达标 6 关 —— 该公式不含开局成语贡献，属保守口径；
> 以"开局感知"校验（Σ缺失字 ≤ 期望掉落×guidedBias）作为硬门槛，全部通过。
