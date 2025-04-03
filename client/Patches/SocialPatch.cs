using ChatShared;
using Comfort.Common;

using EFT.InventoryLogic;
using EFT.Quests;

using HarmonyLib;

using SPT.Reflection.Patching;
using System;
using System.Reflection;
using System.Threading.Tasks;
using UnityEngine;

namespace friendlyPMC.Patches
{
    internal class SocialNetworkClassPatch : ModulePatch
    {

        private static SocialNetworkClass socialNetworkClass = null;
        private static IChatInteractions iChatInteractions;
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(SocialNetworkClass), "method_1");
        }

        [PatchPostfix]
        private static void PatchPostfix(SocialNetworkClass __instance, IChatInteractions session, InventoryController inventoryController, string matchingVersion)
        {
            socialNetworkClass = __instance;
            iChatInteractions = session;
        }

        private static float delay = 0;

        public static void RefreshFriendsList()
        {
            if (socialNetworkClass != null && delay < Time.time)
            {
                delay = Time.time + 2;
                iChatInteractions.GetFriendsList(new Callback<GClass1023>(socialNetworkClass.method_13));
            }
        }
    }
    /** Refresh friends list whenever we send a message to the SquadManager **/
    internal class SocialNetworkClassSendPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(SocialNetworkClass), "SendMessage");
        }

        [PatchPostfix]
        private static void PatchPostfix(DialogueClass dialogue, EMessageType messageType, ChatMessageClass message, Action callback)
        {

            if (dialogue.Profile.Id == "67b0f29e151899410b04aacb")
            {
                string txt = message.Text;
                if (txt.StartsWith("/rename ") || txt.StartsWith("/delete "))
                {
                    Modules.Logger.LogInfo("refereshing friends list");
                    RefreshFriendsList();
                }
            }
        }

        public static async void RefreshFriendsList()
        {
            await Task.Delay(2000);
            SocialNetworkClassPatch.RefreshFriendsList();
        }
    }

    /** Refresh friends list whenever we complete a quest **/
    internal class QuestClassPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(QuestClass), "SetStatus");
        }

        [PatchPostfix]
        private static void PatchPostfix(QuestClass __instance)
        {
            if (__instance.QuestStatus == EQuestStatus.Success)
            {
                SocialNetworkClassPatch.RefreshFriendsList();
            }
        }

    }
}
