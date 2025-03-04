using EFT;
using EFT.Interactive;
using EFT.InventoryLogic;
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
    internal class GClass1642Patch : ModulePatch

    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(GClass1642), "Transit");
        }

        [PatchPrefix]
        private static void PatchPrefix(GClass1642 __instance, TransitPoint point, ref int playersCount, string hash, ref Dictionary<string, ProfileKey> keys, Player player)
        {
            Modules.Logger.LogInfo("playersCount: " + playersCount);
            Modules.Logger.LogInfo("hash: " + hash);
            Modules.Logger.LogInfo("keys: " + keys);
        }
    }
}
