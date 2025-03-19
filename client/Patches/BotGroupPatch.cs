using SPT.Reflection.Patching;
using EFT;
using friendlyPMC.Components;
using friendlyPMC.Modules;
using HarmonyLib;
using System;
using System.Collections.Generic;
using System.Reflection;
using System.Linq;
using UnityEngine;

namespace friendlyPMC.Patches
{
    internal class BotGroupUsecEnemyPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotsGroup), "method_0");

        }
        [PatchPrefix]
        private static bool PatchPrefix(BotsGroup __instance, ref bool __result, IPlayer player)
        {
            // fix Usecs turning hostile because of UsecRaidRemainKills
            if (player.Profile.Info.Side == EPlayerSide.Usec)
            {
                __result = false;
                return false;
            }

            return true;
        }
    }

    internal class BotGroupAddEnemyPatch : ModulePatch
    {

        public static bool PlayerHasKnightQuest(Profile playerProfile)
        {
            if (playerProfile.QuestsData == null) return false;

            if (playerProfile.TryGetTraderInfo(Utils.Props.KnightTrader, out var traderInfo))
            {
                if (traderInfo.Disabled) return false;
            }

            bool hasKnightQuest = false;
            bool hasKnightHostileQuest = false;

            if (Utils.Utils.FlagGet("knightKiller")) return false;

            foreach (var data in playerProfile.QuestsData)
            {
                if (Utils.Props.QuestsHostile["Knight"].Contains(data.Id))
                {

                    if (data.Status == EFT.Quests.EQuestStatus.Started)
                    {
                        hasKnightHostileQuest = true;

                    }
                }
                if (data.Id == Utils.Props.Quests["Knight"][0])
                {
                    if (data.Status == EFT.Quests.EQuestStatus.Success || data.Status == EFT.Quests.EQuestStatus.Started)
                    {
                        hasKnightQuest = true;

                    }
                }
            }

            if (hasKnightHostileQuest) return false;
            if (hasKnightQuest) return true;

            return false;
        }

        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotsGroup), "AddEnemy");

        }
        [PatchPrefix]
        private static bool PatchPrefix(BotsGroup __instance, ref bool __result, IPlayer person, EBotEnemyCause cause)
        {
            if (person == null || (person.IsAI && person.AIData?.BotOwner?.GetPlayer == null))
            {
                return true;
            }

            // prevent followers from adding teammates as an enemy on creation
            if (person.IsAI && person.AIData.BotOwner != null && BossPlayers.WillBeFollower(person.AIData.BotOwner))
            {
                __result = false;
                return false;
            }

            pitAIBossPlayer plBoss = BossPlayers.GetBoss(person.ProfileId);
            bool isAPlayerGroup = BossPlayers.IsBossGroup(__instance.Id);
            BotsGroup bossGroup = plBoss != null ? plBoss.bossGroup : null;

            bool isInitialCause = (cause == EBotEnemyCause.initial || cause == EBotEnemyCause.AddNewMember || cause == EBotEnemyCause.warn || cause == EBotEnemyCause.addBotNoGroup);

            bool badGuy = friendlyPMC.badGuy.Value || Utils.Utils.FlagGet("isBadGuy");

            // prevent Rogues from adding the player and his followers as enemies if they are friends with the Goons
            WildSpawnType groupRole = __instance.InitialBotType;
            List<WildSpawnType> _rougeTypes = Utils.Props.BossFollowersType.ToList();
            _rougeTypes.Add(WildSpawnType.exUsec);

            if (!isAPlayerGroup && isInitialCause && __instance.MembersCount > 0)
            {
                var followerOfBoss = BossPlayers.GetFollowers().Find(x => x.GetBot().ProfileId == person.ProfileId);

                if (
                    (plBoss != null && PlayerHasKnightQuest(plBoss.realPlayer.Profile)) ||
                    (followerOfBoss != null && PlayerHasKnightQuest(followerOfBoss.GetBoss().realPlayer.Profile))
                )
                {
                    bool isRogue = false;
                    for (int i = 0; i < __instance.MembersCount; i++)
                    {
                        var mem = __instance.Member(i);

                        if (_rougeTypes.Contains(mem.Profile.Info.Settings.Role))
                        {
                            isRogue = true;
                            mem.Settings.FileSettings.Boss.SHALL_WARN = false;
                            mem.Settings.FileSettings.Patrol.MAX_YDIST_TO_START_WARN_REQUEST_TO_REQUESTER = 0f;
                        }
                    }

                    if (isRogue)
                    {
                        __result = false;
                        return false;
                    }
                }
            }

            // bad guy flag takes will exclude the player and his followers from the friendly PMC
            if (
                badGuy &&
                !isAPlayerGroup &&
                person.Profile.Info.Side == __instance.Side &&
                (
                    plBoss != null ||
                    BossPlayers.GetFollowers().Find(x => x.GetBot().ProfileId == person.ProfileId) != null
                )
            )
            {
                return true;

            }

            // if friendly PMC side is on, prevent groups from adding same side players as enemies
            if (
                friendlyPMC.friendlyPMCFLAG.Value && isInitialCause &&
                person.Profile.Info.Side == __instance.Side
            )
            {

                for (int i = 0; i < __instance.MembersCount; i++)
                {
                    var mem = __instance.Member(i);
                    mem.Settings.FileSettings.Boss.SHALL_WARN = false;
                    mem.Settings.FileSettings.Patrol.MAX_YDIST_TO_START_WARN_REQUEST_TO_REQUESTER = 0f;
                }
                __result = false;
                return false;
            }

            // from this point if this is not the player boss group, allow adding enemies
            if (!isAPlayerGroup) return true;

            // prevent boss players from being added as enemy to the group
            if (plBoss != null && bossGroup != null && __instance.Id == bossGroup.Id)
            {
                __result = false;
                return false;
            }

            // prevent followers group from adding friendly bots as enemies
            if (
                person.Profile?.Info?.Settings?.Role != null &&
                (
                    (isInitialCause || person.Profile.Info.Settings.Role == WildSpawnType.shooterBTR) &&
                    Utils.Props.friendlyBotTypes.Contains(person.Profile.Info.Settings.Role)
                )
            )
            {
                __result = false;
                return false;
            }

            // prevent Rogues from being added as enemies if they are friends with the player
            pitAIBossPlayer bossOfGroup = BossPlayers.GetBossByGroup(__instance.Id);

            WildSpawnType? personRole = person.Profile?.Info?.Settings?.Role;

            if (isInitialCause && personRole != null && bossOfGroup != null)
            {
                Player bossPlayer = bossOfGroup.realPlayer;
                var friendly = Utils.Props.BossFollowersType.ToList();
                friendly.Add(WildSpawnType.exUsec);
                if (PlayerHasKnightQuest(bossPlayer.Profile))
                {
                    if (
                        friendly.Contains(personRole.Value)
                    )
                    {
                        __result = false;
                        return false;
                    }
                }
            }

            return true;
        }
        /**
         * Whoever makes the player or his followers an enemy will become the enemy of the player's boss group (BTR is the exception)
         */
        [PatchPostfix]
        private static void PatchPostfix(BotsGroup __instance, IPlayer person, EBotEnemyCause cause)
        {
            if (person == null || (person.IsAI && person.AIData?.BotOwner?.GetPlayer == null))
            {
                return;
            }

            if (cause == EBotEnemyCause.warn) return;

            var plBoss = BossPlayers.GetBoss(person.ProfileId);

            bool isFriend = false;

            for (int i = 0; i < __instance.MembersCount; i++)
            {
                var mem = __instance.Member(i);
                // ignore BTR 
                if (
                    mem.Profile.Info.Settings.Role == WildSpawnType.shooterBTR
                )
                {
                    isFriend = true;
                    break;
                }
            }

            if (isFriend) return;

            if (plBoss != null && plBoss.bossGroup != null && plBoss.bossGroup.Id != __instance.Id)
            {
                // - skip if the group is of the Goons and they are just spawning
                if (cause == EBotEnemyCause.AddNewMember)
                {
                    var friendly = Utils.Props.BossFollowersType.ToList();
                    friendly.Add(WildSpawnType.exUsec);

                    bool isFriendly = false;

                    for (int i = 0; i < __instance.MembersCount; i++)
                    {
                        var mem = __instance.Member(i);
                        if (friendly.Contains(mem.Profile.Info.Settings.Role))
                        {
                            isFriendly = true;
                            break;
                        }
                    }

                    if (isFriendly && PlayerHasKnightQuest(plBoss.realPlayer.Profile))
                    {
                        return;
                    }
                }

                try
                {
                    BotsGroup bossGroup = plBoss.bossGroup;

                    for (int i = 0; i < __instance.MembersCount; i++)
                    {
                        var item = __instance.Member(i);
                        bossGroup.AddEnemy(item, cause == EBotEnemyCause.AddNewMember ? EBotEnemyCause.AddNewMember : EBotEnemyCause.addPlayerToBoss);
                    }
                }
                catch (Exception ex)
                {
                    Modules.Logger.LogError("Failed to make a group an enemy");
                    Modules.Logger.LogError(ex);
                }
            }
        }
    }
    /**
    * Patch to force aggression between player groups and same side AI groups when bad guy flag is on
    */
    /*internal class BotsGroupIsPlayerEnemyPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotsGroup), "IsPlayerEnemy");

        }
        [PatchPrefix]
        private static bool PatchPrefix(BotsGroup __instance, ref bool __result, IPlayer player)
        {
            bool badGuy = friendlyPMC.badGuy.Value || Utils.Utils.FlagGet("isBadGuy");
            if (!badGuy) return true;

            if (player == null)
            {
                return true;
            }

            if (player.Side != __instance.Side) return true;

            

            bool isAPlayerGroup = BossPlayers.IsBossGroup(__instance.Id);
            // if this is player's group - make same side AI an enemy
            if (isAPlayerGroup)
            {
                bool isMember = false;
                for (int i = 0; i < __instance.MembersCount; i++)
                {
                    if (__instance.Member(i).ProfileId == player.ProfileId)
                    {
                        isMember = true;
                        break;
                    }
                }

                if (isMember)
                {
                    __result = false;
                    return false;
                }

                __result = true;
                return false;
            }



            // if person is player - make them an enemy to the group
            bool isBoss = BossPlayers.IsPlayerBoss(player.ProfileId);

            if (isBoss)
            {
                __result = true;
                return false;
            }

            // if person a follower - make them an enemy to the group
            BotOwner botOwner = player.IsAI ? player.AIData?.BotOwner : null;

            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                __result = true;
                return false;
            }


            return true;
        }
    }*/

    /**
     * Patch to make friendly bots who just turned on the player to be marked as an enemy by the player's followers
     */
    internal class BotsGroupCheckAddPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotsGroup), "CheckAndAddEnemy");

        }
        [PatchPostfix]
        private static void PatchPostfix(BotsGroup __instance, IPlayer player, bool ignoreAI = false)
        {
            if (player == null || !player.IsAI) return;
            pitAIBossPlayer boss = BossPlayers.GetBoss(player.ProfileId);

            if (boss == null) return;
            if (boss.bossGroup == null) return;

            if (__instance.Id == boss.bossGroup.Id) return;

            for (int i = 0; i < __instance.MembersCount; i++)
            {
                boss.bossGroup.AddEnemy(__instance.Member(i), EBotEnemyCause.addPlayerToBoss);
            }

        }
    }

    // this is used only in case of squad spawnt
    internal class BotsGroupPlayer : BotsGroup
    {
        public BotsGroupPlayer(BotZone zone, IBotGame botGame, BotOwner initialBot, List<BotOwner> enemies, DeadBodiesController deadBodiesController, List<Player> allPlayers, pitAIBossPlayer player) : base(zone, botGame, initialBot, enemies, deadBodiesController, allPlayers, false)
        {
            RemoveEnemy(player.Player());
            AddAlly(player.realPlayer);
            Side = player.realPlayer.Side;

            foreach (var item in Enemies)
            {
                WildSpawnType? Role = item.Value.Player?.Profile?.Info?.Settings?.Role;
                if (
                    Role.HasValue &&
                    Utils.Props.friendlyBotTypes.Contains(Role.Value)
                )
                {
                    RemoveEnemy(item.Value.Player, item.Value.Cause);
                    break;
                }
            }

            initialBot.Settings.GetFriendlyBotTypes().AddRange(Utils.Props.friendlyBotTypes);

            initialBot.Settings.GetEnemyBotTypes().RemoveAll(x => Utils.Props.friendlyBotTypes.Contains(x));
        }
    }
}
