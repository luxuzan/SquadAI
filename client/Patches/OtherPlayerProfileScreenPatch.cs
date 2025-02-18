using Comfort.Common;
using Cysharp.Threading.Tasks;
using EFT;
using EFT.Builds;
using EFT.InventoryLogic;
using EFT.UI;
using GPUInstancer;
using HarmonyLib;
using Newtonsoft.Json;
using SPT.Common.Http;
using SPT.Common.Utils;
using SPT.Reflection.Patching;
using SPT.Reflection.Utils;
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using UnityEngine;

namespace friendlyPMC.Patches
{


    [HarmonyPatch(typeof(GClass3316), "NameLocalizationKey", MethodType.Getter)]
    public static class NameLocalizationKeyPatch
    {
        static bool Prefix(GClass3318 __instance, ref string __result)
        {
            // Modify the result based on ID
            if (OtherPlayerProfileScreenPatch.EquipIds.Contains(__instance.Id))
            {
                __result = __instance.Name;
                return false; // Skip the original method
            }

            return true; // Continue with the original method
        }
    }

    internal class OtherPlayerProfileScreenPatch : ModulePatch
    {
        public static GClass1327 viewedProfile = null;

        public static Transform equipSelector = null;

        public static List<MongoID> EquipIds = new List<MongoID>();
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(OtherPlayerProfileScreen), "Show", new System.Type[] { typeof(OtherPlayerProfileScreen.GClass3523) });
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
                    playerModelWithStatsWindow.OnCustomizationChanged += PlayerModelWithStatsWindow_OnCustomizationChanged;


                    if (PatchConstants.BackEndSession.Profile != null && PatchConstants.BackEndSession.Profile.AccountId == controller.Profile.AccountId)
                    {
                        return;
                    }

                    if(controller.Profile.Info.MemberCategory != EMemberCategory.Group)
                    {
                        return;
                    }

                    Transform parent = GameObject.Find("Menu UI/UI/InventoryOtherPlayerProfile/LeftSide").transform;
                    Transform clothingPanel = parent?.Find("ClothingPanel");
                    if (clothingPanel != null)
                    {
                        clothingPanel.gameObject.SetActive(true);
                        InventoryClothingSelectionPanel inventoryClothingSelectionPanel = clothingPanel.GetComponent<InventoryClothingSelectionPanel>();
                        if (inventoryClothingSelectionPanel != null)
                        {

                            viewedProfile = controller.Profile;
                        }


                        var UIInfo = AccessTools.Field(typeof(OtherPlayerProfileScreen), "UI");
                        if (UIInfo != null)
                        {
                            var UI = UIInfo.GetValue(__instance) as AddViewList;
                            if (UI != null)
                            {

                                var clone = GameObject.Instantiate(clothingPanel, parent, true);
                                clone.name = clothingPanel.name + "_Clone";
                                clone.transform.localPosition += new Vector3(1, 0, 0);

                                InventoryClothingSelectionPanel panel = clone.GetComponent<InventoryClothingSelectionPanel>();
                                UI.AddDisposable(panel);
                                equipSelector = clone;

                            }
                        }

                        if (inventoryClothingSelectionPanel != null)
                        {
                            DisplayClothingOptions(controller.Profile.PlayerVisualRepresentation, playerModelWithStatsWindow, controller.InventoryController, inventoryClothingSelectionPanel);
                        }

                        if (equipSelector != null)
                        {
                            try
                            {
                                DisplayEquipmentOptions(controller, equipSelector.GetComponent<InventoryClothingSelectionPanel>(), playerModelWithStatsWindow);
                            }
                            catch (Exception e)
                            {
                                Modules.Logger.LogError(e);
                            }
                        }
                    }
                }
            }
        }
        /**
         * Update Bot's profile with the new customization
         */
        public static void PlayerModelWithStatsWindow_OnCustomizationChanged(GClass3318 suit)
        {
            if (viewedProfile == null) return;

            var converterClass = typeof(AbstractGame).Assembly.GetTypes()
                .First(t => t.GetField("Converters", BindingFlags.Static | BindingFlags.Public) != null);

            var _defaultJsonConverters = Traverse.Create(converterClass).Field<JsonConverter[]>("Converters").Value;

            RequestHandler.PutJson("/client/game/bot/followersuit", new
            {
                aid = viewedProfile.AccountId,
                suit = new String[] { viewedProfile.Customization[EBodyModelPart.Body], viewedProfile.Customization[EBodyModelPart.Feet] }

            }.ToJson(_defaultJsonConverters));
        }

        /*
        * Replicated and adapted from method_2 of InventoryPlayerModelWithStatsWindow
        */
        private static void DisplayClothingOptions(GClass1917 playerVisualRepresentation, InventoryPlayerModelWithStatsWindow window, InventoryController inventoryController, InventoryClothingSelectionPanel inventoryClothingSelectionPanel)
        {
            InventoryPlayerModelWithStatsWindow.Class2936 @class = new InventoryPlayerModelWithStatsWindow.Class2936();
            @class.playerVisualRepresentation = playerVisualRepresentation;
            @class.inventoryPlayerModelWithStatsWindow_0 = window;
            @class.inventoryController = inventoryController;

            IEnumerable<GClass3318> availableSuites = Singleton<GClass1597>.Instance.AvailableSuites;
            List<GClass3318> list = new List<GClass3318>();
            List<GClass3318> list2 = new List<GClass3318>();
            MongoID mongoID = @class.playerVisualRepresentation.Customization[EBodyModelPart.Body];
            MongoID mongoID2 = @class.playerVisualRepresentation.Customization[EBodyModelPart.Feet];
            GClass3318 gclass = null;
            GClass3318 gclass2 = null;
            foreach (GClass3318 gclass3 in availableSuites)
            {
                GClass3318 gclass4 = gclass3;
                if (gclass4 != null)
                {
                    GClass3319 gclass5;
                    if ((gclass5 = gclass4 as GClass3319) == null)
                    {
                        GClass3320 gclass6;
                        if ((gclass6 = gclass4 as GClass3320) != null)
                        {
                            GClass3320 gclass7 = gclass6;
                            list2.Add(gclass7);
                        }
                    }
                    else
                    {
                        GClass3319 gclass8 = gclass5;
                        list.Add(gclass8);
                    }
                }
                if (mongoID == gclass3.MainBodyPartItem)
                {
                    gclass = gclass3;
                }
                else if (mongoID2 == gclass3.MainBodyPartItem)
                {
                    gclass2 = gclass3;
                }
            }
            inventoryClothingSelectionPanel.Show(list, gclass, list2, gclass2, false, new Action<GClass3318>(@class.method_0));
        }

        private static void DisplayEquipmentOptions(OtherPlayerProfileScreen.GClass3523 controller, InventoryClothingSelectionPanel inventoryClothingSelectionPanel, InventoryPlayerModelWithStatsWindow window)
        {
            GClass1327 profile = controller.Profile;

            string currentTactic = friendlyPMC.optionsLang.tacticOptions[0];
            string currentEquipment = friendlyPMC.optionsLang.equipOptions[0];

            try
            {
                string tacticsBE = RequestHandler.GetJson("/client/game/bot/followerdetails");
                List<BotTactic> BETactics = Json.Deserialize<List<BotTactic>>(tacticsBE);

                foreach (var item in BETactics)
                {
                    if (item.Aid == profile.AccountId)
                    {
                        switch (item.Tactic)
                        {
                            case "Guard":
                                currentTactic = friendlyPMC.optionsLang.tacticOptions[1];
                                break;
                            case "Marksman":
                                currentTactic = friendlyPMC.optionsLang.tacticOptions[2];
                                break;
                            case "Pusher":
                                currentTactic = friendlyPMC.optionsLang.tacticOptions[3];
                                break;
                            case "Holder":
                                currentTactic = friendlyPMC.optionsLang.tacticOptions[4];
                                break;
                            default:
                                currentTactic = friendlyPMC.optionsLang.tacticOptions[0];
                                break;
                        }

                        currentEquipment = item.Equipment == "Default" ? friendlyPMC.optionsLang.equipOptions[0] : item.Equipment;

                        break;
                    }
                }
            }
            catch (Exception ex)
            {
                Modules.Logger.LogError(ex);
            }

            List<GClass3318> tactics = new List<GClass3318>();
            List<GClass3318> equipment = new List<GClass3318>();
            EquipIds.Clear();

            GClass3318 currentTacticItem = new GClass3318
            {
                Name = currentTactic,
                Id = new MongoID()
            };

            GClass3318 currentEquipmentItem = new GClass3318
            {
                Name = currentEquipment,
                Id = new MongoID()
            };
            EquipIds.Add(currentEquipmentItem.Id);

            for (int j = 0; j < friendlyPMC.optionsLang.tacticOptions.Length - 1; j++)
            {
                MongoID id = new MongoID();
                EquipIds.Add(id);
                var item = new GClass3318
                {
                    Name = friendlyPMC.optionsLang.tacticOptions[j],
                    Id = id
                };
                tactics.Add(item);

                if (friendlyPMC.optionsLang.tacticOptions[j] == currentTactic)
                {
                    currentTacticItem = item;
                }
            }

            var buildStorage = PatchConstants.BackEndSession.EquipmentBuildsStorage;

            if (buildStorage != null)
            {
                var equipBuilds = buildStorage.EquipmentBuilds;
                if (equipBuilds != null)
                {
                    equipBuilds.Values.Where((GClass3582 build) =>
                    {
                        return build.BuildType == EEquipmentBuildType.Custom;
                    }).ExecuteForEach((GClass3582 build) =>
                    {
                        MongoID id = new MongoID();
                        EquipIds.Add(id);
                        GClass3318 item = new GClass3318
                        {
                            Name = build.Name,
                            Id = id
                        };
                        equipment.Add(item);

                        if (build.Name == currentEquipmentItem.Name)
                        {
                            currentEquipmentItem = item;
                        }
                    });
                }
            }
            else
            {
                EquipIds.Add(currentEquipmentItem.Id);
                equipment.Add(currentEquipmentItem);
            }


            MongoID id02 = new MongoID();
            EquipIds.Add(id02);

            inventoryClothingSelectionPanel.Show(tactics, currentTacticItem, equipment, currentEquipmentItem, false,
            new Action<GClass3318>((GClass3318 suit) =>
            {
                if (viewedProfile == null) return;

                var converterClass = typeof(AbstractGame).Assembly.GetTypes()
                    .First(t => t.GetField("Converters", BindingFlags.Static | BindingFlags.Public) != null);

                var _defaultJsonConverters = Traverse.Create(converterClass).Field<JsonConverter[]>("Converters").Value;

                if (tactics.Contains(suit))
                {
                    string tactic = "default";
                    if (suit.NameLocalizationKey == friendlyPMC.optionsLang.tacticOptions[1])
                    {
                        tactic = "guard";
                    }
                    else if (suit.NameLocalizationKey == friendlyPMC.optionsLang.tacticOptions[2])
                    {
                        tactic = "marksman";
                    }
                    else if (suit.NameLocalizationKey == friendlyPMC.optionsLang.tacticOptions[3])
                    {
                        tactic = "pusher";
                    }
                    else if (suit.NameLocalizationKey == friendlyPMC.optionsLang.tacticOptions[4])
                    {
                        tactic = "holder";
                    }
                    try
                    {
                        RequestHandler.PutJson("/client/game/bot/followertactic", new
                        {
                            aid = viewedProfile.AccountId,
                            tactic
                        }.ToJson(_defaultJsonConverters));
                    }
                    catch (Exception ex)
                    {
                        Modules.Logger.LogError(ex);
                    }
                }
                else
                {
                    try
                    {
                        RequestHandler.PutJson("/client/game/bot/followerequip", new
                        {
                            aid = viewedProfile.AccountId,
                            equipment = suit.NameLocalizationKey
                        }.ToJson(_defaultJsonConverters));

                        UniTask.Void(async () =>
                        {
                            Result<GClass1945> result = await PatchConstants.BackEndSession.GetOtherPlayerProfile(viewedProfile.AccountId);
                            FieldInfo equipmentField = typeof(GClass1917).GetField("Equipment", BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public);
                            if (result.Failed)
                            {
                                Modules.Logger.LogError(result.Error);
                                return;
                            }

                            equipmentField?.SetValue(profile.PlayerVisualRepresentation, result.Value.Equipment.ToEquipment());

                            FieldInfo playerModelInfo = AccessTools.Field(typeof(InventoryPlayerModelWithStatsWindow), "_playerModelView");
                            if (playerModelInfo != null)
                            {
                                var playerModelView = playerModelInfo.GetValue(window) as PlayerModelView;
                                if(playerModelView != null)
                                {
                                    if (playerModelView.gameObject.activeSelf)
                                    {
                                        playerModelView.Close();
                                    }
                                }
                                window.method_3(profile.PlayerVisualRepresentation, controller.InventoryController);
                            }
                        });
                    }
                    catch (Exception ex)
                    {
                        Modules.Logger.LogError(ex);
                    }
                }
            }));
        }
    }

    internal class OtherPlayerProfileScreenClosePatch : ModulePatch
    {
        protected override MethodBase GetTargetMethod()
        {
            return AccessTools.Method(typeof(OtherPlayerProfileScreen), "Close");
        }
        [PatchPostfix]
        private static void PatchPostfix(OtherPlayerProfileScreen __instance)
        {
            var fieldInfo = AccessTools.Field(typeof(OtherPlayerProfileScreen), "_playerModelWithStatsWindow");
            if (fieldInfo != null)
            {
                var playerModelWithStatsWindow = (InventoryPlayerModelWithStatsWindow)fieldInfo.GetValue(__instance);

                if (playerModelWithStatsWindow != null)
                {
                    playerModelWithStatsWindow.OnCustomizationChanged -= OtherPlayerProfileScreenPatch.PlayerModelWithStatsWindow_OnCustomizationChanged;
                }
            }

            OtherPlayerProfileScreenPatch.viewedProfile = null;

            if (OtherPlayerProfileScreenPatch.equipSelector != null) GameObject.Destroy(OtherPlayerProfileScreenPatch.equipSelector);
            OtherPlayerProfileScreenPatch.equipSelector = null;
        }
    }
}
