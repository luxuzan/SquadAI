using EFT.UI;
using GPUInstancer;
using HarmonyLib;
using SPT.Reflection.Patching;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;

namespace friendlyPMC.Patches
{
    internal class OtherPlayerProfileScreenPatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(OtherPlayerProfileScreen), "Show", new Type[] { typeof(OtherPlayerProfileScreen.GClass3523) });
        }

        [PatchPostfix]
        private static void PatchPostfix(OtherPlayerProfileScreen __instance, OtherPlayerProfileScreen.GClass3523 controller)
        {
            var fieldInfo = AccessTools.Field(typeof(OtherPlayerProfileScreen), "_playerModelWithStatsWindow");
            if (fieldInfo != null)
            {
                var playerModelWithStatsWindow = (InventoryPlayerModelWithStatsWindow)fieldInfo.GetValue(__instance);

                if (playerModelWithStatsWindow != null)
                {
                    Modules.Logger.LogInfo("Has playerModelWithStatsWindow");
                    Transform parent = GameObject.Find("Menu UI/UI/InventoryOtherPlayerProfile/LeftSide").transform;
                    Transform clothingPanel = parent?.Find("ClothingPanel");
                    if(clothingPanel != null)
                    {
                        clothingPanel.gameObject.SetActive(true);
                        InventoryClothingSelectionPanel inventoryClothingSelectionPanel = clothingPanel.GetComponent<InventoryClothingSelectionPanel>();
                        if (inventoryClothingSelectionPanel != null)
                        {
                            //controller.InventoryController
                        }
                    }
                }
            }
        }
    }
}
