using BepInEx.Bootstrap;
using friendlyPMC.Modules;
using HarmonyLib;
using System;
using System.Reflection;

namespace friendlyPMC.Patches
{
    internal class QuestingPatch
    {

        private static Type registrationType = null;
        public static bool isQuestingInstalled()
        {
            return Chainloader.PluginInfos.ContainsKey("com.DanW.QuestingBots");
        }

        public static void PatchQuestingIfInstalled(Harmony harmony)
        {
            if (!isQuestingInstalled())
            {
                return;
            }


            if (registrationType == null)
            {
                registrationType = Type.GetType("SPTQuestingBots.Controllers.BotRegistrationManager, SPTQuestingBots");
            }

            if (registrationType != null)
            {
                harmony.Patch(AccessTools.Method(registrationType, "updateHostileGroupEnemies", new[] { typeof(BotsGroup) }), new HarmonyMethod(typeof(QuestingPatch).GetMethod(nameof(UpdateHostileGroupEnemiesPatch), BindingFlags.NonPublic | BindingFlags.Static)));
            }


            if (registrationType != null)
            {
                Modules.Logger.LogInfo("QuestingBots Patched");
            }
        }

        [HarmonyPrefix]
        private static bool UpdateHostileGroupEnemiesPatch(BotsGroup group)
        {
            if (BossPlayers.IsBossGroup(group.Id))
            {
                return false;
            }

            return true;
        }

    }
}
