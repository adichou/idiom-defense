/**
 * 公开入口门面（package.json exports "." 唯一入口）。
 *
 * 本项目是私有小游戏仓库，公开面只服务一类消费者：`tests/export/` 保留分区
 * （battlecore / mergecore / puzzlecore / controller 与 genLevels / levelCurve / rng 数据守护）的
 * node:test 单测——玩家可触发的行为已迁往 tests/ui 浏览器用例，非玩家可观察的内核契约留在这里。
 * 内部实现（assets/scripts 纯 TS 内核）的跨文件导出统一为 i_ 前缀（包内同侧协作级），
 * 这里以公开名再导出，测试经本入口使用内核，不直连内部模块路径。
 */
import { i_ConfigService, i_applyLevelUp } from '../assets/scripts/config/ConfigService';
import { i_validateConfigs } from '../assets/scripts/config/validation';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  UnitDef,
  UnitGroupId,
  UnitsDef,
  WavePlanGroup,
} from '../assets/scripts/config/types';
import { i_BattleCore, BattleEvent } from '../assets/scripts/battle/BattleCore';
import { i_PathTrack } from '../assets/scripts/battle/pathTrack';
import { i_GameSession, SessionEvent } from '../assets/scripts/battle/GameSession';
import { i_Rng } from '../assets/scripts/core/rng';
import { i_MergeCore } from '../assets/scripts/merge/MergeCore';
import { i_PuzzleCore, i_countChars, i_missingChars, PuzzleDeps } from '../assets/scripts/puzzle/PuzzleCore';
import { i_GameController } from '../assets/scripts/ui/GameController';
import type { UiRules } from '../assets/scripts/ui/GameController';
import { i_LocalSave } from '../assets/scripts/platform/LocalSave';

export {
  i_ConfigService as ConfigService,
  i_applyLevelUp as applyLevelUp,
  i_validateConfigs as validateConfigs,
  i_BattleCore as BattleCore,
  i_PathTrack as PathTrack,
  i_GameSession as GameSession,
  i_Rng as Rng,
  i_MergeCore as MergeCore,
  i_PuzzleCore as PuzzleCore,
  i_countChars as countChars,
  i_missingChars as missingChars,
  i_GameController as GameController,
  i_LocalSave as LocalSave,
};

export type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  PuzzleDeps,
  BattleEvent,
  SessionEvent,
  UiRules,
  UnitDef,
  UnitGroupId,
  UnitsDef,
  WavePlanGroup,
};
