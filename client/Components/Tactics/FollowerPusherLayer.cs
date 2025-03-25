using EFT;
using System;
using friendlyPMC.Modules;
using UnityEngine;
using StandardBrain = GClass26;
namespace friendlyPMC.Components.Tactics
{
    /** 
     * This class is not meant to be used directly as a brain layer, but within one 
     * Enemy Push layer based on Boar follower fight logic
     * **/
    public class FollowerPusherLayer : GClass55
    {
        private FollowerCommonLayer commonLayer;

        public FollowerCommonLayer CommonLayer { get { return commonLayer; } }

        private bool existingCommon = false;

        public CustomNavigationPoint NavigationPoint
        {
            get
            {
                return customNavigationPoint_0;
            }
        }

        protected float holdTimer = 0f;

        public FollowerPusherLayer(BotOwner bot, int priority, FollowerCommonLayer commonLayer = null) : base(bot, priority)
        {
            if (commonLayer != null)
            {
                this.commonLayer = commonLayer;
                existingCommon = true;
            }
            else this.commonLayer = new FollowerCommonLayer(bot, priority);
        }

        public override void OnActivate()
        {
            base.OnActivate();
            if (!existingCommon) commonLayer?.OnActivate();
        }
        public override void Dispose()
        {
            base.Dispose();
            if (!existingCommon) commonLayer?.Dispose();
        }

        public void OrdersChanged()
        {
            commonLayer.OrdersChanged();
        }

        public override void DecisionChanged(AICoreActionResultStruct<BotLogicDecision, StandardBrain>? prevDecision, AICoreActionResultStruct<BotLogicDecision, StandardBrain> nextDecision)
        {
            commonLayer.DecisionChanged(prevDecision, nextDecision);
            base.DecisionChanged(prevDecision, nextDecision);
        }

        public AICoreActionResultStruct<BotLogicDecision, StandardBrain> EngageEnemy(bool pushOrdered = false)
        {

            Vector3 botPosition = botOwner_0.GetPlayer.Transform.position;
            Vector3 enemyPos = botOwner_0.Memory.GoalEnemy.CurrPosition;
            bool enemyVisible = botOwner_0.Memory.GoalEnemy.IsVisible;
            float lastEnemySeenTime = botOwner_0.Memory.GoalEnemy.PersonalLastSeenTime;
            bool inCover = botOwner_0.Memory.IsInCover;

            Utils.Enemy.EnemyDistance distanceToEnemy = Utils.Enemy.Distance(botOwner_0);
            float enemiesAtLocation = 0;
            if (botOwner_0.Memory.GoalEnemy.ProfileId != null)
                enemiesAtLocation = Utils.Enemy.GetEnemiesAtLocation(botOwner_0, botOwner_0.Memory.GoalEnemy, enemyPos);

            // PUSH CASE
            if (botOwner_0.Memory.AttackImmediately || pushOrdered)
            {
                if (
                    // - go for it if enemy is already close and if its low in numbers
                    (distanceToEnemy <= Utils.Enemy.EnemyDistance.Close && enemiesAtLocation < 2) ||
                    // - go for it if ordered
                    (pushOrdered && enemiesAtLocation < 4)
                )
                {
                    BotLogicDecision pushDecision;

                    if (pushOrdered) pushDecision = BotLogicDecision.runToEnemy;
                    else if (distanceToEnemy <= Utils.Enemy.EnemyDistance.Close) pushDecision = BotLogicDecision.goToEnemy;
                    else pushDecision = BotLogicDecision.runToEnemy;

                    // - check if the current enemy is the closest and do a slow approach if not
                    if (!Utils.Enemy.IsClosestEnemy(botOwner_0) && distanceToEnemy <= Utils.Enemy.EnemyDistance.Mid)
                    {
                        pushDecision = BotLogicDecision.goToEnemy;
                    }

                    // -- push if not visible or ordered
                    if (!enemyVisible || pushOrdered)
                    {
                        botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(pushDecision, "pushEnemy");
                    }
                    else
                    {
                        GetApproachablePoint(distanceToEnemy >= Utils.Enemy.EnemyDistance.Mid);
                        if (customNavigationPoint_0 != null)
                        {
                            botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);

                            if (distanceToEnemy >= Utils.Enemy.EnemyDistance.Mid)
                            {
                                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                            }
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.attackMoving, "getInCloseSlow");
                        }
                        else if (distanceToEnemy <= Utils.Enemy.EnemyDistance.VeryClose)
                        {
                            botOwner_0.GoToSomePointData.SetPoint(enemyPos);
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.goToPointTactical, "getInCloseSlow");
                        }
                    }
                }

                // - enemy visible and push conditions not met
                if (enemyVisible)
                {
                    if (distanceToEnemy <= Utils.Enemy.EnemyDistance.Mid)
                    {
                        // -- in cover
                        if (inCover)
                        {
                            // --- try to shot enemy
                            if (enemiesAtLocation < 3 || (botOwner_0.Memory.CurCustomCoverPoint != null && botOwner_0.Memory.CurCustomCoverPoint.CanIShootToEnemy))
                            {
                                if (botOwner_0.Memory.CurCustomCoverPoint != null && botOwner_0.Memory.CurCustomCoverPoint.CanIShootToEnemy)
                                    return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.shootFromCover, "shootFromCover");

                                else
                                {
                                    botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
                                    // --- if enemy is very close, go to him
                                    if (distanceToEnemy <= Utils.Enemy.EnemyDistance.VeryClose)
                                    {
                                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.goToEnemy, "pushEnemy");
                                    }
                                    // --- else find better spot
                                    GetApproachablePoint(distanceToEnemy >= Utils.Enemy.EnemyDistance.Mid);
                                    if (customNavigationPoint_0 != null)
                                    {
                                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.attackMoving, "getInCloseSlow");
                                    }
                                }
                            }
                            // --- too many enemies, find better spot or hold out
                            else
                            {
                                if (holdTimer < Time.time)
                                {

                                    botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                                    float timer = Utils.Utils.Random(2f, 5f);
                                    holdTimer = Time.time + timer + Utils.Utils.Random(2f, 3f);
                                    return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(HoldFor(timer), "wait4it");
                                }
                                else
                                {
                                    GetApproachablePoint();
                                    if (customNavigationPoint_0 != null)
                                    {
                                        botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Protect);
                                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.goToCoverPointTactical, "relocate");
                                    }
                                }
                            }


                        }
                        // -- not in cover
                        else
                        {
                            GetApproachablePoint();
                            if (customNavigationPoint_0 != null)
                            {
                                botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "findCover");
                            }
                        }
                    }
                    // -- enemy is distant but visible
                    else
                    {
                        GetApproachablePoint(true);
                        if (customNavigationPoint_0 != null)
                        {
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                        }
                        else
                        {
                            // No cover point found, hold position temporarily
                            if (holdTimer < Time.time)
                            {
                                botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                                float timer = Utils.Utils.Random(2f, 5f);
                                holdTimer = Time.time + timer + Utils.Utils.Random(2f, 3f);
                                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(HoldFor(timer), "wait4it");
                            }
                        }
                    }
                }
                // - enemy not visible and push conditions not met
                else
                {
                    if (distanceToEnemy <= Utils.Enemy.EnemyDistance.VeryClose)
                    {
                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.goToEnemy, "pushEnemy");
                    }

                    GetApproachablePoint(distanceToEnemy > Utils.Enemy.EnemyDistance.Mid);
                    if (customNavigationPoint_0 != null)
                    {
                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                    }

                    return EnemySearch();
                }
                // play the intimidation game 
            }
            else
            {
                // - enemy is visible
                if (enemyVisible)
                {
                    // -- if the bot is in cover
                    if (inCover)
                    {
                        // --- find an approachable point towards the enemy
                        GetApproachablePoint(distanceToEnemy > Utils.Enemy.EnemyDistance.Mid);
                        if (customNavigationPoint_0 != null)
                        {
                            botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.attackMoving, "getInCloseSlow");
                        }
                        else
                        {
                            // --- no approachable point found, hold position temporarily
                            if (holdTimer < Time.time)
                            {

                                botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                                float timer = Utils.Utils.Random(2f, 5f);
                                holdTimer = Time.time + timer + Utils.Utils.Random(2f, 3f);
                                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(HoldFor(timer), "wait4it");
                            }
                        }
                    }
                    // -- if the bot is not in cover
                    else
                    {
                        // --- find a cover point closer to the enemy
                        GetClosestCoverPoint((botPosition + enemyPos) / 2f, 120f);
                        if (customNavigationPoint_0 != null)
                        {
                            botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                        }
                        else
                        {
                            // --- no cover point found, hold position temporarily
                            if (holdTimer < Time.time)
                            {
                                botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                                float timer = Utils.Utils.Random(2f, 5f);
                                holdTimer = Time.time + timer + Utils.Utils.Random(2f, 3f);
                                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(HoldFor(timer), "wait4it");
                            }
                            else
                                return EnemySearch();
                        }
                    }
                }
                // - if the enemy is not visible
                else if (Time.time - lastEnemySeenTime < Utils.Utils.Random(2f, 5f))
                {
                    // -- find a cover point closer to the enemy's last known position
                    GetApproachablePoint(distanceToEnemy > Utils.Enemy.EnemyDistance.Mid);

                    AICoreActionResultStruct<BotLogicDecision, StandardBrain>? previousDecision = commonLayer.CurrentDecision;

                    if (customNavigationPoint_0 != null && previousDecision?.Reason != "getInCloseFast" && previousDecision?.Reason != "waitAbit")
                    {

                        botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
                        return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                    }
                    else
                    {
                        // -- no cover point found, approach the enemy
                        return EnemySearch();
                    }
                }
            }

            // --  fallback If no conditions are met
            if (holdTimer < Time.time)
            {

                botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                float timer = Utils.Utils.Random(2f, 5f);
                holdTimer = Time.time + timer + Utils.Utils.Random(2f, 3f);
                return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(HoldFor(timer), "waitAbit");
            }
            else
            {
                if (enemyVisible)
                {
                    //botOwner_0.Steering.LookToPoint(botOwner_0.Memory.GoalEnemy.GetCenterPart());
                    var result = commonLayer.DogFight(out customNavigationPoint_0);
                    if (result.HasValue) return result.Value;
                    return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>((BotLogicDecision)CustomBotDecisions.DogFight, "cdg");
                }
                else
                {
                    AICoreActionResultStruct<BotLogicDecision, StandardBrain>? previousDecision = commonLayer.CurrentDecision;

                    if (Utils.Enemy.Distance(botOwner_0) > Utils.Enemy.EnemyDistance.Mid && previousDecision?.Reason != "getInCloseFast" && previousDecision?.Reason != "waitAbit")
                    {
                        GetClosestCoverPointBetween(botPosition, enemyPos);
                        if (customNavigationPoint_0 != null)
                        {
                            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "getInCloseFast");
                        }
                    }
                }

            }

            return EnemySearch();
        }

        public AICoreActionResultStruct<BotLogicDecision, StandardBrain> EnemySearch(string reason = null)
        {

            botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
            return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>((BotLogicDecision)CustomBotDecisions.EnemySearch, reason != null ? reason : "enemy.Search");
        }

        public override AICoreActionEndStruct EndRunToEnemy()
        {
            return commonLayer.EndRunToEnemy();
        }

        public AICoreActionEndStruct EndEnemySearch()
        {
            if (commonLayer.OrderHasChangedRecently)
                return new AICoreActionEndStruct("search.End", true);

            if (!botOwner_0.Memory.HaveEnemy)
            {
                return new AICoreActionEndStruct("enemy.None", true);
            }

            if (botOwner_0.Memory.GoalEnemy.CanShoot && botOwner_0.LookSensor.EnoughDistToShoot(out var info))
            {
                return new AICoreActionEndStruct("enemy.canSh", true);
            }

            if (Time.time - commonLayer.LastTimeHit <= 0.5f)
            {
                return new AICoreActionEndStruct("enemy.ShotMe", true);
            }

            if (Utils.Enemy.Distance(botOwner_0) <= Utils.Enemy.EnemyDistance.VeryClose)
            {
                return new AICoreActionEndStruct("enemy.Close", true);
            }

            return aICoreActionEndStruct;
        }

        public override AICoreActionEndStruct EndHoldPosition()
        {
            try
            {
                if (commonLayer.OrderHasChangedRecently)
                {
                    return new AICoreActionEndStruct("EndHol", true);
                }


                AIBossPlayerLogic gclass363_0 = commonLayer.HasBoss() ? commonLayer.GetBoss().GetBossLogic() : null;

                string text;
                if (botOwner_0.Memory.HaveEnemy && botOwner_0.Memory.GoalEnemy.Person.HealthController.IsAlive && base.method_6(out text))
                {
                    return new AICoreActionEndStruct("cst", true);
                }

                if (commonLayer.TimeToHeal())
                {
                    return new AICoreActionEndStruct("wntHeal", true);
                }

                if (this.customNavigationPoint_0 != null && !this.customNavigationPoint_0.IsFreeById(this.botOwner_0.Id))
                {
                    this.customNavigationPoint_0 = null;
                }
                if (this.customNavigationPoint_0 != null && this.customNavigationPoint_0.CanIShootToEnemy && this.botOwner_0.Memory.IsInCover && this.botOwner_0.Memory.BotCurrentCoverInfo.CovPoint.Id != this.customNavigationPoint_0.Id && Time.time - this.botOwner_0.Memory.ComeToCoverTime > 3f && gclass363_0 != null)
                {
                    this.botOwner_0.Memory.Spotted(false, null, null);
                    this.botOwner_0.Memory.BotCurrentCoverInfo.SetCover(this.customNavigationPoint_0, true);
                    var gclass = gclass363_0;
                    if (gclass != null)
                    {
                        gclass.StartMoveToAttackPoint(botOwner_0.Id);
                    }
                    return new AICoreActionEndStruct("betterCover", true);
                }


                if (commonLayer.ShallGoNearBoss()) return new AICoreActionEndStruct("goNearBoss", true);

                if (base.method_7())
                {
                    return new AICoreActionEndStruct("EndHol", true);
                }
                if (!this.botOwner_0.Memory.IsInCover)
                {
                    return new AICoreActionEndStruct("notInCover", true);
                }
                EnemyInfo goalEnemy = this.botOwner_0.Memory.GoalEnemy;
                if (goalEnemy != null && goalEnemy.IsVisible && goalEnemy.CanShoot)
                {
                    return new AICoreActionEndStruct("CanShoot", true);
                }
                if (gclass363_0.IsHitted && commonLayer.coverType == "close")
                {
                    return new AICoreActionEndStruct("bossHit", true);
                }


                return aICoreActionEndStruct_1;
            }
            catch (Exception e)
            {
                Modules.Logger.LogError("EndHoldPosition Error");
                Modules.Logger.LogError(e);
                return new AICoreActionEndStruct("hpError", true);
            }
        }

        public CustomNavigationPoint GetClosestCoverPoint(Vector3 centerPosition, float searchRadius)
        {
            customNavigationPoint_0 = commonLayer.GetClosestCoverPoint(centerPosition, searchRadius);

            return customNavigationPoint_0;
        }

        public CustomNavigationPoint GetClosestAttackCoverPoint(Vector3 centerPosition, float maxDistance = 150f)
        {
            customNavigationPoint_0 = commonLayer.GetClosestShootCover(centerPosition, maxDistance);
            return customNavigationPoint_0;
        }

        public CustomNavigationPoint GetApproachablePoint(bool inbetween = false)
        {
            customNavigationPoint_0 = commonLayer.GetApproachableCover(inbetween);
            return customNavigationPoint_0;

        }

        public CustomNavigationPoint GetClosestCoverPointBetween(Vector3 pointA, Vector3 pointB)
        {
            customNavigationPoint_0 = Utils.Covers.GetClosestCoverPointBetween(botOwner_0, pointA, pointB);
            if (customNavigationPoint_0 != null) botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);
            return customNavigationPoint_0;
        }
    }
}
