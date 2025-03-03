using SPT.Reflection.Patching;

using EFT;

using friendlyPMC.Components;
using friendlyPMC.Modules;
using HarmonyLib;
using System;
using System.Reflection;
using System.Collections.Generic;


namespace friendlyPMC.Patches
{
    internal class FollowRequestPatch : ModulePatch
    {

        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotGroupRequestController),"TryAskFollowMeRequest");

        }
        [PatchPrefix]
        private static bool PatchPrefix(BotGroupRequestController __instance, ref bool __result, IPlayer player, BotOwner posibleExecuter)
        {

            pitAIBossPlayer playerBoss = BossPlayers.Instance.GetBossPlayer(player.ProfileId);

            if (playerBoss != null && posibleExecuter != null)
            {
                bool isAFollower = BossPlayers.IsFollower(posibleExecuter);

                if (isAFollower)
                {
                    // if BOT is already a follower, allow "follow me" request to take place if it is the boss who is requesting it
                    if (posibleExecuter.BotFollower.HaveBoss)
                    {
                        if (posibleExecuter.BotFollower.BossToFollow.IsMe(playerBoss.Player()))
                        {
                            return true;
                        // - this is a follower of someone else
                        } 
                        else
                        {
                            posibleExecuter.BotTalk.TrySay(EPhraseTrigger.Negative);
                            posibleExecuter.Gesture.TryGestus(EInteraction.NoGesture, true);
                            __result = false;
                            return false;
                        }
                    }
                }
                // allow player to request a BOT to follow him
                if (player.Side == posibleExecuter.Side)
                {
                    bool canPickup = false;
                    List<BotFollowerPlayer> followers = BossPlayers.GetFollowersByBoss(player.ProfileId);
                    int currentFollowers = followers.Count;
                    int pickLimit = Utils.SpawnHelper.Pickups + followers.FindAll(f=>f.IsSquadMate).Count;
                    // if restrictions are enabled, limit the pickups based on player vs bot level
                    if(Utils.SpawnHelper.Restrictions && pickLimit > 0) 
                    {
                        int playerLevel = player.Profile.Info.Level;
                        int botLevel = posibleExecuter.Profile.Info.Level;
                        int maxPickups = 10;
                        int minLevel = 10; 

                        int currentLimit = pickLimit;

                        if (playerLevel < minLevel)
                        {
                            canPickup = false;
                        } 
                        else 
                        {
                            int allowedMin = playerLevel - Math.Max(1, currentLimit / 2);
                            int allowedMax = playerLevel + Math.Min(10, currentLimit * 2);

                            if (botLevel < allowedMin || botLevel > allowedMax)
                            {
                                canPickup = false;
                            } 
                            else 
                            {
                                int adjustedLimit = Math.Max(1, currentLimit - (currentFollowers / 2));
                                if (adjustedLimit > 0 && currentFollowers < maxPickups)
                                {
                                    canPickup = true;
                                }
                            }
                        }
                    }
                    else
                    {
                        canPickup = followers.Count < pickLimit;
                    }

                    // add BOT as follower to the player BOSS if limit was not reached
                    if (canPickup)
                    {
                        if (BossPlayers.AddFollower(posibleExecuter, playerBoss) != null)
                        {
                            // - bot signals "OK"
                            Utils.Utils.SetTimeout(() =>
                            {
                                posibleExecuter.BotTalk.TrySay(EPhraseTrigger.Roger, false);
                                posibleExecuter.Gesture.TryGestus(EInteraction.OkGesture, true);
                            },500);
                        } else
                        {
                            posibleExecuter.BotTalk.TrySay(EPhraseTrigger.DontKnow, false);
                        }
                    }
                    else
                    {
                        // bot signals "NO"
                        posibleExecuter.BotTalk.TrySay(EPhraseTrigger.Negative);
                        posibleExecuter.Gesture.TryGestus(EInteraction.NoGesture, true);
                    }

                    __result = false;
                    return false;
                } else
                {
                    // bot signals "NO"
                    posibleExecuter.BotTalk.TrySay(EPhraseTrigger.Toxic);
                    posibleExecuter.Gesture.TryGestus(EInteraction.GetOffGesture, true);
                    __result = false;
                    return false;
                }

            }
            // allow default to take place
            return true;
        }
    }

    internal class HoldRequestPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(BotGroupRequestController), "TryActivateWait");

        }
        [PatchPrefix]
        private static bool PatchPrefix(BotGroupRequestController __instance, IPlayer player, BotOwner posibleExecuter)
        {

            pitAIBossPlayer playerBoss = BossPlayers.Instance.GetBossPlayer(player.ProfileId);


            if (playerBoss != null && posibleExecuter != null)
            {
                // boss can only send hold requests to it's followers
                if (BossPlayers.IsFollower(posibleExecuter, playerBoss))
                {

                    return true;
                }

                // bot signals "NO"
                posibleExecuter.BotTalk.TrySay(EPhraseTrigger.Negative);
                posibleExecuter.Gesture.TryGestus(EInteraction.NoGesture, true);

                return false;
            }
            // allow default to take place
            return true;
        }
    }

}
