using Comfort.Common;
using EFT;
using EFT.Interactive;
using EFT.InventoryLogic;
using friendlyPMC.Components;
using friendlyPMC.Modules;
using HarmonyLib;
using SPT.Reflection.Patching;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;

namespace friendlyPMC.Patches
{
    /** On extracting via transit point, remember bots the player was with so we can re-spawn them **/
    internal class TransitPointPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(TransitPoint), "method_6");
        }

        [PatchPostfix]
        private static void PatchPostfix(string groupId,
                        HashSet<string> __result,  // The returned hashSet
                        HashSet<string> singlePlayers,
                        HashSet<string> partyPlayers,
                        ref bool partyIsFull)
        {
            partyIsFull = true;

            IEnumerable<IPlayer> groupPlayers = Singleton<GameWorld>.Instance.GroupPlayers(groupId, null);

            Modules.Logger.LogInfo("patching transitpoint");

            foreach (IPlayer player in groupPlayers)
            {
                if (BossPlayers.IsPlayerBoss(player.ProfileId))
                {
                    pitAIBossPlayer boss = BossPlayers.GetBoss(player.ProfileId);
                    BossPlayers.GetFollowersByBoss(player.ProfileId).ForEach(follower =>
                    {
                        BotOwner bot = follower.GetBot();

                        if (follower != null && !bot.IsDead && (follower.IsSquadMate || Utils.Props.BossFollowersType.Contains(bot.Profile.Info.Settings.Role)))
                        {
                            InfoClass info = bot.Profile.Info;
                            
                            MainMenuControllerPatch.TransitPlayers.Add(new GClass1341(new GClass1340 {
                                AccountId = bot.AccountId,
                                Id = bot.Profile.Id,
                                Info = new GClass1339
                                {
                                    Level = info.Level,
                                    PrestigeLevel = info.PrestigeLevel,
                                    MemberCategory = info.MemberCategory,
                                    SelectedMemberCategory = info.SelectedMemberCategory,
                                    Nickname = bot.Profile.GetCorrectedNickname(),
                                    Side = info.Side,
                                    SavageLockTime = player.Profile.Info.SavageLockTime,
                                    SavageNickname = player.Profile.Info.Nickname,
                                    GameVersion = info.GameVersion,
                                    HasCoopExtension = info.HasCoopExtension
                                }
                            }));

                            Utils.Utils.FlagSet("RaidTransit", true);
                        }
                    });

                }
            }
        }
    }
}
