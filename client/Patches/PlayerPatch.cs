using SPT.Reflection.Patching;

using EFT;

using friendlyPMC.Modules;
using HarmonyLib;
using System;
using System.Reflection;
using System.Collections.Generic;
using friendlyPMC.Components;
using Comfort.Common;
using EFT.InventoryLogic;
using UnityEngine;
using static EFT.Profile;
using UnityEngine.Profiling;
using EFT.Counters;
using EFT.HealthSystem;
using System.Data;

namespace friendlyPMC.Patches
{

    internal class AIDataContructPatch : ModulePatch
    {

        public static Dictionary<string, GClass551> playerAIData = new Dictionary<string, GClass551>();
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Constructor(typeof(GClass551), new Type[] { typeof(BotOwner), typeof(Player) });
        }
        // overwrite AIData to make it use our pitAIBossPlayer
        [PatchPostfix]
        private static void PatchPostfix(GClass551 __instance, BotOwner owner, Player player)
        {
            if (owner == null && player != null)
            {
                // remove old AIBossPlayer
                try
                {
                    if (__instance.AIBossPlayer != null && __instance.AIBossPlayer.GetType() != typeof(pitAIBossPlayer))
                    {
                        __instance.AIBossPlayer.Dispose();
                        pitAIBossPlayer boss = BossPlayers.GetBoss(player.ProfileId);
                        // replace AIBossPlayer with ours
                        if (boss != null)
                        {
                            var field = AccessTools.Field(typeof(GClass551), "<AIBossPlayer>k__BackingField");
                            field.SetValue(__instance, boss);
                            Logger.LogInfo("Replaced AIBossPlayer in AIData with ours");
                        }
                    }

                }
                catch (Exception ex)
                {
                    Logger.LogError("Failed to dispose old AIBossPlayer");
                    Logger.LogError(ex);
                }



                if (!playerAIData.ContainsKey(player.ProfileId))
                    playerAIData.Add(player.ProfileId, __instance);
            }

        }
    }
    internal class AIBossPlayerPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(AIBossPlayer), "OfferBot");
        }
        // do not let OfferBot run, we have our own method for adding followers to the player
        // somehow this is not fired in pitAIBossPlayer
        [PatchPrefix]
        private static bool PatchPrefix(AIBossPlayer __instance, BotOwner bot)
        {
            if (__instance.Player() == null || __instance.Player().IsAI) return true;
            return false;
        }
    }
    /** Handle firing TeamStatus and OverThere commands inside PlayPhraseOrGesture so that the enemy does not hear them **/
    internal class GamePlayerOwnerPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(GamePlayerOwner), "PlayPhraseOrGesture");
        }

        [PatchPrefix]
        private static bool PatchPrefix(GamePlayerOwner __instance, int actionId, bool aggressive)
        {
            pitAIBossPlayer boss = BossPlayers.GetBoss(__instance.Player.ProfileId);

            if ((EPhraseTrigger)actionId == (EPhraseTrigger)CustomPhrases.TeamStatus)
            {

                if (boss != null)
                {
                    BotEventHandler.GClass659 info = new BotEventHandler.GClass659
                    {
                        phrase = (EPhraseTrigger)CustomPhrases.TeamStatus,
                        PlayerRequester = __instance.Player
                    };

                    boss.PhraseSaid(info);

                    foreach (var receiver in Receivers.GetReceivers())
                    {
                        receiver.Value.PhraseSaid(info);
                    }
                }
                return false;

            }
            else if ((EPhraseTrigger)actionId == (EPhraseTrigger)CustomPhrases.OverThere)
            {

                if (boss != null)
                {
                    InteractableObjects.CheckSeenEnemies(boss.Player());
                }

                if (!__instance.Player.HandsController.IsInInteractionStrictCheck())
                {
                    if (__instance.Player.HandsController is Player.FirearmController)
                    {

                        foreach (var receiver in Receivers.GetReceivers())
                        {
                            GClass501 data = new GClass501
                            {
                                Gesture = (EInteraction)CustomGestures.OverThere,
                                Player = __instance.Player
                            };

                            receiver.Value.GestusShown(data);
                        }

                        (__instance.Player.HandsController as Player.FirearmController).CurrentOperation.ShowGesture(EInteraction.ThereGesture);

                    }
                    else if (__instance.Player.HandsIsEmpty)
                    {

                        foreach (var receiver in Receivers.GetReceivers())
                        {
                            GClass501 data = new GClass501
                            {
                                Gesture = (EInteraction)CustomGestures.OverThere,
                                Player = __instance.Player
                            };

                            receiver.Value.GestusShown(data);
                        }
                    }
                }


                return false;
            }
            // fix for 0.15 not triggering the gesture shown event when it comes from the boss
            if (boss != null && actionId <= 9)
            {

                foreach (var receiver in Receivers.GetReceivers())
                {
                    receiver.Value.GestusShown(new GClass501
                    {
                        Gesture = (EInteraction)actionId,
                        Player = boss.Player()
                    });
                }
            }

            return true;
        }
    }
    /** Check if player killed a Goon to see if we need to penalize him**/
    internal class GClass1999KillPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(LocationStatisticsCollectorAbstractClass), "OnEnemyKill");
        }

        [PatchPostfix]
        private static void PatchPostfix(LocationStatisticsCollectorAbstractClass __instance, DamageInfoStruct damage, EDamageType lethalDamageType, EBodyPart bodyPart, EPlayerSide playerSide, WildSpawnType role, string playerAccountId, string playerProfileId, string playerName, string groupId, int level, int killExp, float distance, int hour, List<string> targetEquipment, HealthEffects enemyEffects, List<string> zoneIds, bool isFriendly, bool isAI)
        {
            var playerField = typeof(LocationStatisticsCollectorAbstractClass).GetField("player_0", BindingFlags.NonPublic | BindingFlags.Instance);
            if (playerField == null) return;
            Player player = (Player)playerField.GetValue(__instance);
            if (player == null || !BossPlayers.IsPlayerBoss(player.ProfileId)) return;

            // penalize Knight standing if player kills any of the goons after they become netural
            if (Utils.Props.BossFollowersType.Contains(role) && player.Profile.TryGetTraderInfo(Utils.Props.KnightTrader, out var traderInfo) && !traderInfo.Disabled)
            {

                foreach (var data in player.Profile.QuestsData)
                {
                    if (Utils.Props.Quests["Knight"][0] == data.Id && data.Status == EFT.Quests.EQuestStatus.Success)
                    {

                        double standing = player.Profile.GetTraderStanding(Utils.Props.KnightTrader);
                        traderInfo.SetStanding(Math.Max(0.1, standing - 0.1));
                        break;
                    }
                }
            }
        }
    }
    /** Check if a follower made a  kill see if we need to count it as a quest kill **/
    internal class GClass1996KillPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(GClass1996), "OnEnemyKill");
        }
        // overwrite AIData to make it use our pitAIBossPlayer
        [PatchPostfix]
        private static void PatchPostfix(GClass1996 __instance, DamageInfoStruct damage, EDamageType lethalDamageType, EBodyPart bodyPart, EPlayerSide playerSide, WildSpawnType role, string playerAccountId, string playerProfileId, string playerName, string groupId, int level, int killExp, float distance, int hour, List<string> targetEquipment, HealthEffects enemyEffects, List<string> zoneIds, bool isFriendly, bool isAI)
        {
            try
            {
                var playerField = typeof(GClass1996).GetField("player_0", BindingFlags.NonPublic | BindingFlags.Instance);
                if (playerField == null) return;
                Player player = (Player)playerField.GetValue(__instance);
                // have kills of the Goons count as quest kills when needed
                if (player == null) return;

                BotFollowerPlayer follower = BossPlayers.GetFollowers().Find((fl) => fl.GetBot().ProfileId == player.ProfileId);

                if (follower == null) return;

                BotOwner bot = follower.GetBot();
                pitAIBossPlayer boss = follower.GetBoss();

                bool knightKiller = false;
                bool pipeKiller = false;
                bool birdEyeKiller = false;

                if (Utils.Props.BossFollowersType.Contains(player.Profile.Info.Settings.Role))
                {

                    // - check if the aggressor is Knight
                    if (player.Profile.Info.Settings.Role == WildSpawnType.bossKnight)
                    {
                        knightKiller = true;
                    }
                    // - check if the aggressor is BigPipe
                    else if (player.Profile.Info.Settings.Role == WildSpawnType.followerBigPipe)
                    {
                        pipeKiller = true;
                    }
                    // - check if the aggressor is BirdEye
                    else if (player.Profile.Info.Settings.Role == WildSpawnType.followerBirdEye)
                    {
                        birdEyeKiller = true;
                    }
                }

                // - partial recreation of the "Test" condition that normally runs for player
                List<string> list = new List<string>();
                Item weapon2 = damage.Weapon;

                list.Add("Any");

                if (playerSide == EPlayerSide.Usec)
                {
                    list.Add("Usec");
                    list.Add("AnyPmc");
                }
                else if (playerSide == EPlayerSide.Bear)
                {
                    list.Add("Bear");
                    list.Add("AnyPmc");
                }
                else if (playerSide == EPlayerSide.Savage)
                {
                    list.Add("Savage");
                    list.Add("Bot");
                }


                string location = player.Location;
                float teamDistance = Vector3.Distance(player.Position, boss.Position);

                Utils.Utils.FlagSet("knightKiller", knightKiller);
                Utils.Utils.FlagSet("pipeKiller", pipeKiller);
                Utils.Utils.FlagSet("birdEyeKiller", birdEyeKiller);

                // - check if the kill is a quest kill
                if (knightKiller || pipeKiller || birdEyeKiller || follower.IsSquadMate)
                {

                    list.ForEach(target =>
                    {
                        boss.realPlayer.AbstractQuestControllerClass.CheckKillConditionCounter(target, playerProfileId, targetEquipment, weapon2, bodyPart, location, distance, role.ToStringNoBox<WildSpawnType>(), hour, enemyEffects, player.HealthController.BodyPartEffects, zoneIds, new string[] { });
                    });
                    if (knightKiller) Utils.Utils.FlagSet("knightKiller", false);
                    if (pipeKiller) Utils.Utils.FlagSet("pipeKiller", false);
                    if (birdEyeKiller) Utils.Utils.FlagSet("birdEyeKiller", false);
                }
                // - we are going to use the code that normally runs for the player but on the follower in order for his expereince to be updated : LocationStatisticsCollectorAbstractClass.OnEnemyKill
                if (!follower.IsSquadMate) return;

                float num = 0f;
                SessionCountersClass sessionCounters = player.Profile.EftStats.SessionCounters;
                BackendConfigSettingsClass.GClass1503 GClass1503_0 = Singleton<BackendConfigSettingsClass>.Instance.Experience;
                if (bodyPart == EBodyPart.Head)
                {
                    if (playerSide - EPlayerSide.Usec > 1)
                    {
                        if (playerSide != EPlayerSide.Savage)
                        {
                            num = 0f;
                        }
                        else
                        {
                            num = GClass1503_0.Kill.BotHeadShotMult;
                        }
                    }
                    else
                    {
                        num = GClass1503_0.Kill.PmcHeadShotMult;
                    }
                }

                bool flag2 = weapon2 is ThrowWeapItemClass;

                int num2 = killExp;
                switch (playerSide)
                {
                    case EPlayerSide.Usec:
                    case EPlayerSide.Bear:
                        num2 = GClass1503_0.Kill.VictimLevelExp;
                        break;
                    case EPlayerSide.Savage:
                        num2 = killExp;
                        if (num2 < 0)
                        {
                            num2 = GClass1503_0.Kill.VictimBotLevelExp;
                        }

                        break;
                }

                int @int = sessionCounters.GetInt(SessionCounterTypesAbstractClass.Kills);
                float num3 = (float)GClass1503_0.Kill.GetKillingBonusPercent(@int) / 100f;
                int num4 = (int)((float)num2 * num);
                int num5 = (int)((float)num2 * num3);


                if (num2 > 0)
                {
                    sessionCounters.AddInt(num2, SessionCounterTypesAbstractClass.ExpKillBase);
                }
                if (num4 > 0)
                {
                    sessionCounters.AddInt(num4, SessionCounterTypesAbstractClass.ExpKillBodyPartBonus);
                }
                if (num5 > 0)
                {
                    sessionCounters.AddInt(num5, SessionCounterTypesAbstractClass.ExpKillStreakBonus);
                }
            }
            catch (Exception ex)
            {
                Modules.Logger.LogError(ex);
            }
        }
    }
    /** Check if a follower made a kill to see if we need to count it as a quest kill **/
    internal class PlayerKilledPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(Player), "OnBeenKilledByAggressor");
        }

        [PatchPostfix]
        private static void PatchPostfix(Player __instance, IPlayer aggressor, DamageInfoStruct damageInfo, EBodyPart bodyPart, EDamageType lethalDamageType)
        {
            try
            {
                if(aggressor == null || aggressor.Profile == null || aggressor.Profile.Info == null || aggressor.Profile.Info.Settings == null) return;

                Player enemyPlayer = __instance.GameWorld.GetAlivePlayerByProfileID(aggressor.ProfileId);
                if (enemyPlayer == null)
                {
                    return;
                }

                EPlayerSide playerSide = __instance.Side;
                
                BotFollowerPlayer follower = BossPlayers.GetFollowers().Find((fl) => fl.GetBot().ProfileId == enemyPlayer.ProfileId);

                if (follower == null) return;

                BotOwner bot = follower.GetBot();
                pitAIBossPlayer boss = follower.GetBoss();

                // have kills of the Goons count as quest kills when needed
                bool knightKiller = false;
                bool pipeKiller = false;
                bool birdEyeKiller = false;

                if (Utils.Props.BossFollowersType.Contains(enemyPlayer.Profile.Info.Settings.Role))
                {

                    // - check if the aggressor is Knight
                    if (enemyPlayer.Profile.Info.Settings.Role == WildSpawnType.bossKnight)
                    {
                        knightKiller = true;
                    }
                    // - check if the aggressor is BigPipe
                    else if (enemyPlayer.Profile.Info.Settings.Role == WildSpawnType.followerBigPipe)
                    {
                        pipeKiller = true;
                    }
                    // - check if the aggressor is BirdEye
                    else if (enemyPlayer.Profile.Info.Settings.Role == WildSpawnType.followerBirdEye)
                    {
                        birdEyeKiller = true;
                    }
                }

                // - partial recreation of the "Test" condition that normally runs for player
                List<string> list = new List<string>();
                Item weapon2 = damageInfo.Weapon;

                list.Add("Any");

                if (playerSide == EPlayerSide.Usec)
                {
                    list.Add("Usec");
                    list.Add("AnyPmc");
                }
                else if (playerSide == EPlayerSide.Bear)
                {
                    list.Add("Bear");
                    list.Add("AnyPmc");
                }
                else if (playerSide == EPlayerSide.Savage)
                {
                    list.Add("Savage");
                    list.Add("Bot");
                }


                string location = enemyPlayer.Location;
                float distance = Vector3.Distance(enemyPlayer.Position, __instance.Position);
                float teamDistance = Vector3.Distance(enemyPlayer.Position, boss.Position);

                Utils.Utils.FlagSet("knightKiller", knightKiller);
                Utils.Utils.FlagSet("pipeKiller", pipeKiller);
                Utils.Utils.FlagSet("birdEyeKiller", birdEyeKiller);

                // - check if the kill is a quest kill
                if (teamDistance <= 80f && (knightKiller || pipeKiller || birdEyeKiller || follower.IsSquadMate))
                {
                    list.ForEach(target =>
                    {
                        boss.realPlayer.AbstractQuestControllerClass.CheckKillConditionCounter(target, __instance.ProfileId, __instance.Inventory.EquippedInSlotsTemplateIds, weapon2, bodyPart, location, distance, __instance.Profile.Info.Settings.Role.ToStringNoBox<WildSpawnType>(), __instance.CurrentHour, __instance.HealthController.BodyPartEffects, enemyPlayer.HealthController.BodyPartEffects, __instance.TriggerZones, new string[] { });
                    });

                    if (knightKiller) Utils.Utils.FlagSet("knightKiller", false);
                    if (pipeKiller) Utils.Utils.FlagSet("pipeKiller", false);
                    if (birdEyeKiller) Utils.Utils.FlagSet("birdEyeKiller", false);
                }

                // - we are going to use the code that normally runs for the player but on the follower in order for his experience to be updated : LocationStatisticsCollectorAbstractClass.OnEnemyKill
                if (!follower.IsSquadMate) return;

                float num = 0f;
                SessionCountersClass sessionCounters = enemyPlayer.Profile.EftStats.SessionCounters;
                BackendConfigSettingsClass.GClass1503 GClass1503_0 = Singleton<BackendConfigSettingsClass>.Instance.Experience;
                if (bodyPart == EBodyPart.Head)
                {
                    if (playerSide - EPlayerSide.Usec > 1)
                    {
                        if (playerSide != EPlayerSide.Savage)
                        {
                            num = 0f;
                        }
                        else
                        {
                            num = GClass1503_0.Kill.BotHeadShotMult;
                        }
                    }
                    else
                    {
                        num = GClass1503_0.Kill.PmcHeadShotMult;
                    }
                }

                bool flag2 = weapon2 is ThrowWeapItemClass;

                int killExp = __instance.Profile.Info.Settings.Experience;

                int num2 = killExp;
                switch (playerSide)
                {
                    case EPlayerSide.Usec:
                    case EPlayerSide.Bear:
                        num2 = GClass1503_0.Kill.VictimLevelExp;
                        break;
                    case EPlayerSide.Savage:
                        num2 = killExp;
                        if (num2 < 0)
                        {
                            num2 = GClass1503_0.Kill.VictimBotLevelExp;
                        }

                        break;
                }

                int @int = sessionCounters.GetInt(SessionCounterTypesAbstractClass.Kills);
                float num3 = (float)GClass1503_0.Kill.GetKillingBonusPercent(@int) / 100f;
                int num4 = (int)((float)num2 * num);
                int num5 = (int)((float)num2 * num3);


                if (num2 > 0)
                {
                    sessionCounters.AddInt(num2, SessionCounterTypesAbstractClass.ExpKillBase);
                }
                if (num4 > 0)
                {
                    sessionCounters.AddInt(num4, SessionCounterTypesAbstractClass.ExpKillBodyPartBonus);
                }
                if (num5 > 0)
                {
                    sessionCounters.AddInt(num5, SessionCounterTypesAbstractClass.ExpKillStreakBonus);
                }
            }
            catch (Exception ex)
            {
                Modules.Logger.LogError(ex);
            }
        }
    }
}