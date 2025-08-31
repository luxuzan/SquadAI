using EFT;
using friendlyPMC.Modules;
using HarmonyLib;
using System;
using System.Linq;
using System.Net.NetworkInformation;
using System.Reflection;

using HitAffectClass = GClass583;

namespace friendlyPMC.Patches
{
    internal class SAINPatch
    {
        public static bool IsSAINInstalled()
        {
            return AppDomain.CurrentDomain.GetAssemblies().Any(a => a.GetName().Name == "SAIN");
        }

        private static Type squadType = null;
        private static Type SAINEnableClass = null;

        private static Type enemyTalk = null;
        private static Type GroupClass = null;

        public static void PatchSAINIfInstalled(Harmony harmony)
        {
            if (!IsSAINInstalled()) return;

            if (squadType == null)
            {
                squadType = Type.GetType("SAIN.BotController.Classes.Squad, SAIN");
            }

            if (SAINEnableClass == null)
            {
                SAINEnableClass = Type.GetType("SAIN.SAINEnableClass, SAIN");
            }


            if (enemyTalk == null)
            {
                enemyTalk = Type.GetType("SAIN.SAINComponent.Classes.Talk.EnemyTalk, SAIN");

            }

            if (GroupClass == null)
            {
                GroupClass = Type.GetType("SAIN.SAINComponent.Classes.Talk.GroupTalk, SAIN");
            }


            /* if (squadType != null)
            {
                // disable this for followers
                harmony.Patch(AccessTools.Method(squadType, "clearPlayerPlace"), new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchClearPlayerPlace), BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.Instance)));
            } */

            if (SAINEnableClass != null)
            {
                MethodInfo IsBotExcluded = AccessTools.Method(SAINEnableClass, "IsBotExcluded", new Type[] { typeof(BotOwner) });

                if (IsBotExcluded != null)
                {
                    harmony.Patch(IsBotExcluded, new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchisBotExcluded), BindingFlags.NonPublic | BindingFlags.Static)));
                    Logger.LogInfo("Successfully patched IsBotExcluded(BotOwner)");
                }
                else
                {
                    Logger.LogError("Cannot find IsBotExcluded method in SAINEnableClass");
                }

            }

            if (enemyTalk != null)
            {
                harmony.Patch(AccessTools.Method(enemyTalk, "playerTalked"), new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchPlayerTalked), BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.Instance)));
            }

            if (GroupClass != null)
            {
                harmony.Patch(AccessTools.Method(GroupClass, "EnemyConversation"), new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchEnemyConvesation), BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.Instance)));
            }

            // prevent some SAIN patches
            var target = AccessTools.Method(typeof(BotAimingClass), "method_11");

            HarmonyMethod stub;

            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotAimingClassMethod11), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchAimSteer), BindingFlags.NonPublic | BindingFlags.Static))
                );

                Logger.LogInfo("SAIN Prevent Patch BotAimingClass.method_11");
            }

            /*target = AccessTools.Method(typeof(BotAimingClass), nameof(BotAimingClass.LoseTarget));
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotAimingClassLoseTarget), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchLooseTarget), BindingFlags.NonPublic | BindingFlags.Static))
                );
                Logger.LogInfo("SAIN Prevent Patch BotAimingClass.LoseTarget");
            }*/

            target = AccessTools.PropertySetter(typeof(BotAimingClass), nameof(BotAimingClass.Status));
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotAimingClassStatus), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchBotAimingClassStatus), BindingFlags.NonPublic | BindingFlags.Static))
                );
                Logger.LogInfo("SAIN Prevent Patch BotAimingClass.Status");
            }

            target = AccessTools.Method(typeof(BotAimingClass), "method_13");
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotAimingClassMethod13), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchBotAimingClassMethod13), BindingFlags.NonPublic | BindingFlags.Static))
                );
                Logger.LogInfo("SAIN Prevent Patch BotAimingClass.method_13");
            }

            target = AccessTools.Method(typeof(BotAimingClass), "method_7");
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotAimingClassMethod7), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchBotAimingClassMethod7), BindingFlags.NonPublic | BindingFlags.Static))
                );
                Logger.LogInfo("SAIN Prevent Patch BotAimingClass.method_7");
            }

            target = AccessTools.Method(typeof(BotSteering), nameof(BotSteering.Steering));
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(BotSteeringSteering), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchBotSteeringSteering), BindingFlags.NonPublic | BindingFlags.Static))
                );
                Logger.LogInfo("SAIN Prevent Patch BotSteering.Steering");
            }

            target = AccessTools.Method(typeof(HitAffectClass), nameof(HitAffectClass.DoAffection));
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(HitAffectClassDoAffection), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchHitAffectClassDoAffection), BindingFlags.NonPublic | BindingFlags.Static))
                );

                Logger.LogInfo("SAIN Prevent Patch HitAffectClass.DoAffection");
            }

            target = AccessTools.Method(typeof(HitAffectClass), nameof(HitAffectClass.Affect));
            if (target != null)
            {
                stub = new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(HitAffectClassAffect), BindingFlags.Public | BindingFlags.Static));
                harmony.CreateReversePatcher(target, stub).Patch();

                harmony.Patch(
                    target,
                    prefix: new HarmonyMethod(typeof(SAINPatch).GetMethod(nameof(PatchHitAffectClassAffect), BindingFlags.NonPublic | BindingFlags.Static))
                );

                Logger.LogInfo("SAIN Prevent Patch HitAffectClass.Affect");
            }


            if (squadType != null && SAINEnableClass != null)
            {
                Logger.LogInfo("SAIN Patched");
            }
        }
        [HarmonyPrefix]
        private static bool PatchClearPlayerPlace(object __instance, IPlayer player)
        {

            PropertyInfo membersProperty = squadType.GetProperty("Members");

            if (membersProperty == null)
            {
                return true;
            }

            var Members = membersProperty.GetValue(__instance);

            if (Members == null)
            {
                return true;
            }

            bool allow = true;

            if (BossPlayers.Instance == null) return allow;

            try
            {
                // Get the type of the dictionary
                Type dictionaryType = Members.GetType();
                // Get the enumerator method
                MethodInfo getEnumeratorMethod = dictionaryType.GetMethod("GetEnumerator");
                // Get the enumerator
                var enumerator = getEnumeratorMethod.Invoke(Members, null);
                // Get the type of the enumerator
                Type enumeratorType = enumerator.GetType();
                // Get the MoveNext method
                MethodInfo moveNextMethod = enumeratorType.GetMethod("MoveNext");
                // Get the Current property
                PropertyInfo currentProperty = enumeratorType.GetProperty("Current");

                while ((bool)moveNextMethod.Invoke(enumerator, null))
                {
                    var current = currentProperty.GetValue(enumerator);

                    // Get the KeyValuePair type
                    Type kvpType = current.GetType();

                    // Get the Value property
                    PropertyInfo valueProperty = kvpType.GetProperty("Value");

                    var bot = valueProperty.GetValue(current);
                    if (bot != null)
                    {

                        Type botType = bot.GetType();
                        PropertyInfo botOwnerProperty = botType.GetProperty("BotOwner");

                        if (botOwnerProperty != null)
                        {

                            BotOwner botOwner = botOwnerProperty.GetValue(bot) as BotOwner;

                            if (botOwner == null)
                            {

                                return true;
                            }

                            if (botOwner != null && BossPlayers.IsFollower(botOwner))
                            {
                                allow = false;
                                break;
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Logger.LogError("Failed to run SAIN clearPlayerPlace Patch");
                Logger.LogError(ex);
            }
            return allow;
        }



        [HarmonyPrefix]
        private static bool PatchisBotExcluded(BotOwner botOwner, ref bool __result)
        {
            if (BossPlayers.IsFollower(botOwner))
            {
                __result = true;
                return false;
            }
            return true;
        }

        [HarmonyPrefix]
        private static bool PatchPlayerTalked(EPhraseTrigger phrase, ETagStatus mask, Player player)
        {
            if (phrase == (EPhraseTrigger)CustomPhrases.TeamStatus || phrase == (EPhraseTrigger)CustomPhrases.OverThere)
            {
                return false;
            }

            return true;
        }

        [HarmonyPrefix]
        private static bool PatchEnemyConvesation(EPhraseTrigger trigger, ETagStatus status, Player player)
        {
            return PatchPlayerTalked(trigger, status, player);
        }


        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotAimingClass), "method_11")]
        public static void BotAimingClassMethod11(BotAimingClass __instance, UnityEngine.Vector3 dir)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }
        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchAimSteer(BotAimingClass __instance, UnityEngine.Vector3 dir)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                BotAimingClassMethod11(__instance, dir);

                return false;
            }

            // Let SAIN run
            return true;
        }

        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotAimingClass), nameof(BotAimingClass.LoseTarget))]
        public static void BotAimingClassLoseTarget(BotAimingClass __instance)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchLooseTarget(BotAimingClass __instance)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                BotAimingClassLoseTarget(__instance);
                return false;
            }

            return true;
        }


        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotAimingClass), "set_Status")]
        public static void BotAimingClassStatus(BotAimingClass __instance, AimStatus value)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchBotAimingClassStatus(BotAimingClass __instance, AimStatus value)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                BotAimingClassStatus(__instance, value);
                return false;
            }

            return true;
        }

        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotAimingClass), nameof(BotAimingClass.method_13))]
        public static void BotAimingClassMethod13(BotAimingClass __instance)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchBotAimingClassMethod13(BotAimingClass __instance)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                BotAimingClassMethod13(__instance);
                return false;
            }

            return true;
        }

        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotAimingClass), nameof(BotAimingClass.method_7))]
        public static float BotAimingClassMethod7(BotAimingClass __instance, float dist, float ang)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
            return 0;
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchBotAimingClassMethod7(BotAimingClass __instance, ref float __result, float dist, float ang)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                __result = BotAimingClassMethod7(__instance, dist, ang);
                return false;
            }

            return true;
        }

        [HarmonyReversePatch]
        [HarmonyPatch(typeof(BotSteering), nameof(BotSteering.Steering))]
        public static void BotSteeringSteering(BotSteering __instance)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchBotSteeringSteering(BotSteering __instance)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                BotSteeringSteering(__instance);
                return false;
            }

            return true;
        }

        [HarmonyReversePatch]
        [HarmonyPatch(typeof(HitAffectClass), nameof(HitAffectClass.DoAffection))]
        public static void HitAffectClassDoAffection(HitAffectClass __instance)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchHitAffectClassDoAffection(HitAffectClass __instance)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                HitAffectClassDoAffection(__instance);
                return false;
            }

            return true;
        }

        //HitAffectClass.Affect
        [HarmonyReversePatch]
        [HarmonyPatch(typeof(HitAffectClass), nameof(HitAffectClass.Affect))]
        public static UnityEngine.Vector3 HitAffectClassAffect(HitAffectClass __instance, UnityEngine.Vector3 dir)
        {
#if DEBUG
            throw new NotImplementedException("Stub for reverse patching.");
#endif
            return UnityEngine.Vector3.zero;
        }

        [HarmonyPriority(Priority.First)]
        [HarmonyPrefix]
        private static bool PatchHitAffectClassAffect(HitAffectClass __instance, ref UnityEngine.Vector3 __result, UnityEngine.Vector3 dir)
        {
            var botOwner = __instance?.botOwner_0;
            if (botOwner != null && BossPlayers.IsFollower(botOwner))
            {
                __result = HitAffectClassAffect(__instance, dir);
                return false;
            }

            return true;
        }
    }
}
