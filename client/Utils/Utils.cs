using EFT;
using System.Collections.Generic;
using UnityEngine.AI;
using UnityEngine;
using friendlyPMC.Components;
using System;

namespace friendlyPMC.Utils
{
    internal class BotDetails
    {
        public string Aid { get; set; }
        public string Tactic { get; set; }

        public string Equipment { get; set; }

        public string Voice { get; set; }

        public string Head { get; set; }
    }
    internal class BotChar
    {
        public MongoID Id { get; set; }
        public string Name { get; set; }
    }
    internal class BotVoice : BotChar
    {
        public string Voice { get; set; }
    }
    internal class BotTactic : BotChar
    {
        public string Tactic { get; set; }
    }
    internal class BotCharacteristics
    {
        public List<BotVoice> Voices { get; set; }
        public List<BotChar> Heads { get; set; }
        public List<BotChar> Equipment { get; set; }
        public List<BotTactic> Tactics { get; set; }
    }

    internal class PitConfig
    {
        public bool ScavSquad { get; set; }
        public int ScavSquadSize { get; set; }
        public bool ScavSquadKarma { get; set; }
        public int Pickups { get; set; }
        public bool Restrictions { get; set; }
    }

    public class Utils
    {

        private static Dictionary<string, bool> flags = new Dictionary<string, bool>();

        private static Dictionary<string, int> values = new Dictionary<string, int>();


        /** Get distance between 2 points via navigation path **/
        public static float GetNavDistance(Vector3 point1, Vector3 point2, NavMeshPath existingMesh = null)
        {
            NavMeshPath navMeshPath = existingMesh != null ? existingMesh : new NavMeshPath();
            navMeshPath.ClearCorners();
            bool resut = NavMesh.CalculatePath(point1, point2, -1, navMeshPath);

            if (resut && navMeshPath.status == NavMeshPathStatus.PathComplete)
            {
                return navMeshPath.CalculatePathLength();
            }
            else
            {
                return Vector3.Distance(point2, point1);
            }
        }

        public static bool IsWithinDistance(Vector3 point1, Vector3 point2, float distance)
        {
            return (point1 - point2).sqrMagnitude <= distance * distance;
        }

        /** Shortcut to check if bot has boss **/
        public static bool HasBoss(BotOwner botOwner)
        {
            return botOwner.BotFollower.HaveBoss && botOwner.BotFollower.BossToFollow is pitAIBossPlayer;
        }
        /** Shortcut to get the boss the follower has **/
        public static pitAIBossPlayer GetBoss(BotOwner botOwner)
        {
            return (pitAIBossPlayer)botOwner.BotFollower.BossToFollow;
        }
        /** Recreation of javascript SetTimeout **/
        public static GClass605.Class290 SetTimeout(Action func, int timer, bool isLopped = false)
        {
            float num = timer / 1000;

            GClass605.Class291 @class = new GClass605.Class291();
            @class.gclass605_0 = StaticManager.Instance.TimerManager;
            @class.timer = new GClass605.Class290();
            @class.timer.Init(new Action(@class.method_0), new Action(@class.method_1));
            @class.timer.Start(Time.time + num, num, isLopped);

            @class.timer.OnTimer += () =>
            {
                try
                {
                    func();
                }
                catch (Exception ex)
                {
                    Modules.Logger.LogError("Exception in SetTimeout");
                    Modules.Logger.LogError(ex);
                }
            };


            return @class.timer;
        }
        /** Shortcut to EFT method of doign MakeTimer in relation to bot activity **/
        public static GClass605.IBotTimer SetBotTimer(Action func, float seconds)
        {
            var Timer = StaticManager.Instance.TimerManager.MakeTimer(TimeSpan.FromSeconds(seconds), false);

            Timer.OnTimer += () =>
            {
                try
                {
                    func();
                }
                catch (Exception ex)
                {
                    Modules.Logger.LogError("Exception in SetBotTimer");
                    Modules.Logger.LogError(ex);
                }
            };

            return Timer;
        }


        public static void FlagSet(string flag, bool value)
        {
            flags[flag] = value;
        }

        public static bool FlagGet(string flag)
        {
            flags.TryGetValue(flag, out var value);
            return value || false;
        }

        public static void ValueSet(string flag, int value)
        {
            values[flag] = value;
        }

        public static int ValueGet(string flag)
        {
            values.TryGetValue(flag, out var value);
            return value;
        }

        public static void FlagsClear()
        {
            flags.Clear();
        }


        public static void ValuesClear()
        {
            values.Clear();
        }

        public static float GetScaledValue(float baseValue, float increment, int level, float maxValue)
        {
            return Math.Min(baseValue + (increment * level), maxValue);
        }
        /** Optimized version of GClass369.IsDangerPositionFarEnough **/
        public static bool IsDangerPositionFarEnough(Vector3 positionToCheck, IEnumerable<Vector3> positionsIMustCare, float minSDistToEnemy)
        {
            foreach (var pos in positionsIMustCare)
            {
                if ((pos - positionToCheck).sqrMagnitude < minSDistToEnemy)
                {
                    return false;
                }
            }
            return true;
        }

        /** Optimized version of GClass344.CanShootToTarget **/
        public static bool CanShootToTarget(ShootPointClass shootToPoint, Vector3 firePos, LayerMask mask, bool doubleSide = false)
        {
            if (shootToPoint == null) return false;

            Vector3 direction = shootToPoint.Point - firePos;
            float distance = direction.magnitude; // Precompute magnitude

            RaycastHit[] hits = new RaycastHit[1]; // Prevents memory allocations

            // Try shooting forward first
            if (Physics.RaycastNonAlloc(new Ray(firePos, direction), hits, distance * shootToPoint.DistCoef, mask) == 0)
            {
                return true; // No obstruction, we can shoot
            }

            // If doubleSide is enabled, try shooting from the target back to firePos
            if (doubleSide && Physics.RaycastNonAlloc(new Ray(shootToPoint.Point, -direction), hits, distance, mask) == 0)
            {
                return true; // No obstruction from the other side either
            }

            return false; // Something is blocking the shot
        }

        public static bool CanShootToTarget(ShootPointClass shootToPoint, CustomNavigationPoint point, LayerMask mask, bool doubleSide = false)
        {
            bool flag = CanShootToTarget(shootToPoint, point.FirePosition, mask, doubleSide);
            point.CanIShootToEnemy = flag;
            return flag;
        }

        public static float Random(float a, float b)
        {
            return GClass824.Random(a, b);
        }

        public static int RandomSing()
        {
            return GClass824.RandomSing();
        }
    }
}
