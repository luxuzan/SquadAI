
using EFT;
using EFT.InventoryLogic;
using friendlyPMC.Components.Tactics;
using friendlyPMC.Modules;
using friendlyPMC.Utils;
using System;
using System.Diagnostics;
using UnityEngine;
using UnityEngine.AI;
using static UnityEngine.UI.GridLayoutGroup;

namespace friendlyPMC.Components
{
    // GClass48 is followerBoar Fight layer
    /**
     * Main fight layer for the followers
     */
    internal class FollowerFightLayer : GClass48
    {

        private float bossInnerRadius
        {
            get { return commonLayer.bossInnerRadius; }
        }
        public float bossOuterRadius
        {
            get { return commonLayer.bossOuterRadius; }
        }

        private float coverTimer = 0f;
        private float suppressTime = 0f;

        private float grSuppressTime = 0f;
        private bool grSupport = false;

        private bool ordersAreHold = false;
        private bool ordersAreAttack = false;
        private bool ordersAreReqroup = false;

        private bool holdTactic = false;
        private bool rushTactic = false;
        private bool allyTactic = false;
        private bool sniperTactic = false;
        private bool guardTactic = false;

        private bool wantsToHeal = false;

        private bool bossUnderAttack = false;

        private string tactic = "default";

        public NavMeshPath NavMeshPath
        {
            get
            {
                return commonLayer.NavMeshPath;
            }
        }

        private FollowerCommonLayer commonLayer;
        private FollowerHolderLayer holderLayer;
        private FollowerPusherLayer pusherLayer;
        private FollowerSniperLayer sniperLayer;
        private FollowerGuard guardLayer;

        private bool ordersChanged
        {
            get
            {
                return commonLayer.OrderHasChangedRecently;
            }
        }

        public FollowerCommonLayer CommonLayer
        {
            get => commonLayer;
        }

        public FollowerPusherLayer PusherLayer
        {
            get => pusherLayer;
        }

        public FollowerHolderLayer HolderLayer
        {
            get => holderLayer;
        }

        public FollowerSniperLayer SniperLayer
        {
            get => sniperLayer;
        }

        public FollowerFightLayer(BotOwner bot, int priority) : base(bot, priority)
        {
            sniperLayer = new FollowerSniperLayer(bot, priority);
            commonLayer = sniperLayer.CommonLayer;
            holderLayer = new FollowerHolderLayer(bot, priority, commonLayer);
            pusherLayer = new FollowerPusherLayer(bot, priority, commonLayer);
            // guard is support
            guardLayer = new FollowerGuard(bot, priority, PusherLayer);

        }
        public override void OnActivate()
        {
            base.OnActivate();
            sniperLayer.OnActivate();
            holderLayer.OnActivate();
            pusherLayer.OnActivate();
            guardLayer.OnActivate();
        }

        public override void Dispose()
        {
            base.Dispose();
            sniperLayer.Dispose();
            holderLayer.Dispose();
            pusherLayer.Dispose();
            guardLayer.Dispose();
        }

        public void SetBossFightTactic(string tactic)
        {
            rushTactic = false;
            holdTactic = false;
            allyTactic = false;
            sniperTactic = false;
            guardTactic = false;


            if (tactic != null) tactic = tactic.ToLower();

            if (tactic == "ally" || tactic == "assist")
            {
                allyTactic = true;
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Assist");
            }
            else if (tactic == "push")
            {
                rushTactic = true;
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Push");
            }
            else if (tactic == "defend")
            {
                holdTactic = true;
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Hold");
            }
            else if (tactic == "marksman")
            {
                sniperTactic = true;
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Marksman");
            }
            else if (tactic == "guard" || tactic == "support")
            {
                guardTactic = true;
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Guard");
            }
            else
            {
                (botOwner_0.Brain.BaseBrain as FollowerBrain).SetTactic("Default");
            }
        }


        public void CoverType(string type)
        {
            commonLayer.CoverType(type);
        }
        public override string Name()
        {
            if (holdTactic) tactic = "defend";
            else if (rushTactic) tactic = "push";
            else if (allyTactic) tactic = "assist";
            else if (sniperTactic) tactic = "marksman";
            else if (guardTactic) tactic = "guard";
            else tactic = "default";
            if (ordersAreAttack) tactic += ":atk";
            else if (ordersAreHold) tactic += ":hld";

            return "FBPFight" + tactic;
        }
        public override bool ShallUseNow()
        {
            if (wantsToHeal) return true;

            if (commonLayer.CurrentDecision.HasValue && commonLayer.CurrentDecision.Value.Action == BotLogicDecision.suppressGrenade)
            {
                return true;
            }

            if (!botOwner_0.Memory.HaveEnemy)
            {
                if (ordersAreAttack || ordersAreHold)
                {
                    ordersAreAttack = false;
                    ordersAreHold = false;

                    if (
                        botOwner_0.BotRequestController.CurRequest != null &&
                        botOwner_0.BotRequestController.CurRequest.BotRequestType == BotRequestType.attackClose
                    )
                    {
                        botOwner_0.BotRequestController.CurRequest.Complete();
                    }
                }

                grSupport = false;

                return false;
            }

            if (InteractableObjects.IsTaker(botOwner_0)) return false;

            return true;
        }

        public bool HasBoss()
        {
            return commonLayer.HasBoss();
        }

        public pitAIBossPlayer GetBoss()
        {
            return commonLayer.GetBoss();
        }

        public bool ShallGoNearBoss()
        {
            return commonLayer.ShallGoNearBoss();
        }

        public void OrdersChanged()
        {
            commonLayer.OrdersChanged();
        }

        public AICoreActionResultStruct<BotLogicDecision> DefendPosition(Vector3 interestPosition)
        {
            AICoreActionResultStruct<BotLogicDecision> holder = holderLayer.DefendPosition(interestPosition);
            customNavigationPoint_0 = holderLayer.NavigationPoint;

            return holder;
        }

        public AICoreActionResultStruct<BotLogicDecision> EngageEnemy(bool pushOrdered = false)
        {
            AICoreActionResultStruct<BotLogicDecision> engage = pusherLayer.EngageEnemy(pushOrdered);
            customNavigationPoint_0 = pusherLayer.NavigationPoint;

            return engage;
        }

        public AICoreActionResultStruct<BotLogicDecision> GuardTactic()
        {
            AICoreActionResultStruct<BotLogicDecision> engage = guardLayer.GetDecision();
            customNavigationPoint_0 = pusherLayer.NavigationPoint;

            return engage;
        }


        public AICoreActionResultStruct<BotLogicDecision> DefaultTactic()
        {
            Vector3 interestPosition = HasBoss() ? GetBoss().Position : botOwner_0.GetPlayer.Transform.position;

            if (commonLayer.coverType == "far")
            {
                interestPosition = botOwner_0.GetPlayer.Transform.position;
            }

            Utils.Enemy.EnemyDistance enemyDistance = Enemy.Distance(botOwner_0);

            if (allyTactic)
            {
                if (botOwner_0.Memory.AttackImmediately && commonLayer.IsEnemyLowThreat())
                {
                    if (enemyDistance <= Enemy.EnemyDistance.Mid)
                        return EngageEnemy();
                    else
                        return pusherLayer.EnemySearch();
                }

                if (enemyDistance > Enemy.EnemyDistance.Mid || !commonLayer.IsEnemyLowThreat()) return sniperLayer.GetDecision();

                return pusherLayer.EnemySearch();
            }
            else if ((ordersAreHold || holdTactic) && !ordersAreAttack)
            {

                if (!ordersAreHold && !ordersAreAttack && holdTactic)
                {

                    if (botOwner_0.Memory.AttackImmediately && commonLayer.IsEnemyLowThreat() && enemyDistance <= Utils.Enemy.EnemyDistance.Close)
                        return EngageEnemy();

                }

                return DefendPosition(interestPosition);
            }
            else if (ordersAreAttack || rushTactic) return EngageEnemy(ordersAreAttack);

            if (botOwner_0.Memory.AttackImmediately && enemyDistance <= Enemy.EnemyDistance.Mid)
            {
                return EngageEnemy();
            }
            else
            {
                if (enemyDistance >= Enemy.EnemyDistance.Mid || !botOwner_0.Memory.AttackImmediately)
                    return new AICoreActionResultStruct<BotLogicDecision>((BotLogicDecision)CustomBotDecisions.GuardToCover, "coverBoss");
                else
                    return pusherLayer.EnemySearch();
            }
        }

        public AICoreActionResultStruct<BotLogicDecision> DecideTactic()
        {
            if (guardTactic)
            {   
                if (ordersAreAttack) return EngageEnemy(true);

                if (commonLayer.coverType == "far")
                {
                    if (Enemy.Distance(botOwner_0) <= Enemy.EnemyDistance.Mid)
                    {
                        tracer = "#18";
                        return EngageEnemy();
                    }
                    else
                    {
                        tracer = "#19";
                        return pusherLayer.EnemySearch();
                    }
                }
                tracer = "#20";
                return GuardTactic();
            }

            AICoreActionResultStruct<BotLogicDecision> defaultDecision = DefaultTactic();

            if (!guardTactic && !sniperTactic && botOwner_0.Memory.HaveEnemy)
            {
                // borrow the auto suppression from guard layer
                if (!botOwner_0.Memory.GoalEnemy.IsSuppressed() && botOwner_0.Memory.GoalEnemy.ShallISuppress())
                {
                    bool useGrenade = botOwner_0.Settings.FileSettings.Core.CanGrenade && GClass824.Random(0f, 2f) > 1f && Utils.Enemy.Distance(botOwner_0) == Utils.Enemy.EnemyDistance.Close;
                    ThrowWeapType? grenadeType = new ThrowWeapType?(ThrowWeapType.frag_grenade);
                    // - check if player is too close when using grenade
                    if (useGrenade && botOwner_0.WeaponManager.Grenades.HaveGrenadeOfType(grenadeType.Value))
                    {
                        Vector3 playerPos = commonLayer.HasBoss() ? commonLayer.GetBoss().Player().Transform.position : botOwner_0.GetPlayer.Position;
                        if (Vector3.Distance(playerPos, botOwner_0.Memory.GoalEnemy.CurrPosition) < 12f)
                        {
                            useGrenade = false;
                        }
                    }
                    tracer = "#21";
                    return guardLayer.method_29(useGrenade, defaultDecision.Action);
                }
            }

            return defaultDecision;
        }
        private string tracer = "";
        public AICoreActionResultStruct<BotLogicDecision> GetDecisionBackup()
        {
            tracer = "#1";
            BotRequest request = botOwner_0.BotRequestController.CurRequest;

            Vector3 botPosition = botOwner_0.GetPlayer.Transform.position;
            Vector3 bossPosition = HasBoss() ? GetBoss().Position : botPosition;

            if (request != null && request.BotRequestType == BotRequestType.wait)
            {
                ordersAreHold = true;
            }
            else
            {
                ordersAreHold = false;
            }

            if (request != null && request.BotRequestType == BotRequestType.attackClose)
            {
                ordersAreAttack = true;
            }
            else
            {
                ordersAreAttack = false;
            }

            if (request != null && request.BotRequestType == (BotRequestType)CustomBotRequestType.Regroup)
            {
                ordersAreReqroup = true;
            }
            else
            {
                ordersAreReqroup = false;
            }

            // assist and sniper do not do push
            if (allyTactic || sniperTactic)
            {
                ordersAreAttack = false;
                if (allyTactic) ordersAreHold = false;
            }

            // is in dogfight
            AICoreActionResultStruct<BotLogicDecision>? aicoreActionResultStruct = commonLayer.DogFight(out customNavigationPoint_0);
            tracer = "#2";
            if (aicoreActionResultStruct != null)
            {
                return (AICoreActionResultStruct<BotLogicDecision>)aicoreActionResultStruct;
            }
            // needs healing?
            aicoreActionResultStruct = commonLayer.NeedHeal(out customNavigationPoint_0);
            tracer = "#3";
            if (aicoreActionResultStruct != null)
            {
                wantsToHeal = true;
                if (request != null && request.BotRequestType != BotRequestType.wait) request.Complete(); // cancel requests when needing to heal
                return (AICoreActionResultStruct<BotLogicDecision>)aicoreActionResultStruct;
            }
            wantsToHeal = false;

            AIBossPlayerLogic gclass363_0 = HasBoss() ? GetBoss().GetBossLogic() : null;
            bossUnderAttack = gclass363_0 != null ? gclass363_0.IsHitted : false;

            // Check if the bot has received the regroup command
            if (ordersAreReqroup && GetNavDistance(bossPosition) > commonLayer.regroupMinDistance && (!botOwner_0.Memory.HaveEnemy || !botOwner_0.Memory.GoalEnemy.IsVisible))
            {
                aicoreActionResultStruct = commonLayer.GetCloserToBoss(out customNavigationPoint_0);
                tracer = "#4";
                if (aicoreActionResultStruct != null)
                    return (AICoreActionResultStruct<BotLogicDecision>)aicoreActionResultStruct;
            }

            // suppression fire request
            if (!sniperTactic && request != null && request.BotRequestType == BotRequestType.suppressionFire)
            {
                if (grSupport && grSuppressTime > Time.time)
                {
                    tracer = "#5";
                    return guardLayer.GrenadierDecision();
                }

                grSupport = false;

                // - guard(support) can use grenade launcher 
                if ((botOwner_0.Brain.BaseBrain as FollowerBrain)?.defaultTactic == "Guard" && grSuppressTime < Time.time)
                {
                    AICoreActionResultStruct<BotLogicDecision>? launcherDecicion = guardLayer.CanDoGrenadierSuppressRequest(new Ray(request.Requester.Transform.position, request.Requester.LookDirection));
                    tracer = "#6";
                    if (launcherDecicion.HasValue)
                    {
                        grSuppressTime = Time.time + 5f;
                        grSupport = true;

                        return launcherDecicion.Value;
                    }
                }

                suppressTime = Time.time + 2.5f;
                tracer = "#7";
                return guardLayer.method_29(false, guardLayer.method_31());
            }

            // throw grenade request
            tracer = "#8";
            if (!sniperTactic && request != null && request.BotRequestType == BotRequestType.throwGrenade)
                return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.throwGrenadeFromPlace, "throwGrenadeRequest");

            // spread out request
            tracer = "#9";
            if (
                request != null &&
                (request.BotRequestType == BotRequestType.getInCover || request.BotRequestType == BotRequestType.hide)
            )
            {
                if (botOwner_0.Memory.HaveEnemy && botOwner_0.Memory.GoalEnemy.CanShoot)
                {
                    request.Complete();
                }
                else
                {
                    GetCoverPoint(botPosition, Props.coverSearchRadius);

                    if (customNavigationPoint_0 != null)
                    {
                        Utils.Utils.SetTimeout(() =>
                        {
                            if (
                                botOwner_0 != null && !botOwner_0.IsDead && botOwner_0.BotState == EBotState.Active && request != null &&
                                (request.BotRequestType == BotRequestType.hide || request.BotRequestType == BotRequestType.getInCover)
                            )
                            {
                                request.Complete();
                            }

                        }, 4000);
                        botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Ambush);
                        return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.runToCover, "runToCover");
                    }
                    else
                    {
                        request.Complete();
                    }
                }
            }
            tracer = "#10";
            // check if the boss is under attack
            if (!allyTactic && bossUnderAttack && (commonLayer.coverType == "close") && (!botOwner_0.Memory.HaveEnemy || !botOwner_0.Memory.GoalEnemy.IsVisible))
            {
                // - switch the bot's enemy to the one attacking the boss
                BotOwner closestEnemy = HasBoss() ? GetBoss().ClosestEnemy() : null;
                if (closestEnemy != null)
                {
                    GetBoss().PrioritizeEnemy(botOwner_0, closestEnemy);
                }
                // - guard(support) tries to get in front of the boss
                if (guardTactic)
                {
                    tracer = "#11";
                    if (GetNavDistance(bossPosition) > commonLayer.sprintDistance)
                    {
                        GetClosestAttackCoverPoint(closestEnemy ? closestEnemy.Position : bossPosition, bossOuterRadius);
                        if (customNavigationPoint_0 != null)
                            return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.runToCover, "protectBossFast");
                        else
                            return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.attackMoving, "protectBossSlow");
                    }
                    else
                    {
                        return EngageEnemy();
                    }
                }
                // - sniper tries to find shooting spot
                if (sniperTactic || holdTactic)
                {
                    tracer = "#12";
                    GetClosestAttackCoverPoint(botPosition);
                    if (customNavigationPoint_0 != null)
                    {
                        return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.runToCover, "relocateFast");
                    }
                    else
                    {
                        return new AICoreActionResultStruct<BotLogicDecision>((BotLogicDecision)CustomBotDecisions.CoverToCover, "coverBoss");
                    }
                }
                tracer = "#13";
                // - try and get back to the boss
                GetClosestCoverPoint(bossPosition, bossOuterRadius);

                if (customNavigationPoint_0 != null)
                {
                    botOwner_0.Tactic.SetTactic(BotsGroup.BotCurrentTactic.Attack);

                    if (GetNavDistance(customNavigationPoint_0.Position) > commonLayer.sprintDistance)
                    {
                        return new AICoreActionResultStruct<BotLogicDecision>(BotLogicDecision.runToCover, "protectBossFast");
                    }
                    else
                    {
                        return new AICoreActionResultStruct<BotLogicDecision>((BotLogicDecision)CustomBotDecisions.attackRetreat, "protectBossSlow");
                    }
                }
                else
                {
                    tracer = "#14";
                    return BotLogicDecisions.RegroupToBoss(botOwner_0);
                }
            }

            // come here request during fights
            if (request != null && request.BotRequestType == BotRequestType.followMe)
                return new AICoreActionResultStruct<BotLogicDecision>((BotLogicDecision)CustomBotDecisions.MoveToPoint, "req:comeHere");

            // go there request during fights
            if (request != null && request.BotRequestType == BotRequestType.goToPoint)
            {
                return new AICoreActionResultStruct<BotLogicDecision>((BotLogicDecision)CustomBotDecisions.MoveToPoint, "req:goCheck");
            }

            if (botOwner_0.Memory.HaveEnemy && botOwner_0.Memory.GoalEnemy.Owner.IsRole(WildSpawnType.marksman))
                return commonLayer.MarksManFight(out customNavigationPoint_0);


            if (commonLayer.ReachedCover)
            {
                tracer = "#15";
                return commonLayer.HoldPositionFor(GClass824.Random(2f, 3f));
            }

            // ally tactic will make the bot always fight in hold mode
            if (allyTactic)
            {
                ordersAreAttack = false;
                ordersAreHold = false;
                return DecideTactic();
            }

            if (sniperTactic)
            {
                AICoreActionResultStruct<BotLogicDecision> decision = sniperLayer.GetDecision();
                customNavigationPoint_0 = sniperLayer.NavigationPoint;

                sniperLayer.CheckCanSwitchToSecondary(decision, Utils.Enemy.Distance(botOwner_0));
                return decision;
            }
            tracer = "#17";
            return DecideTactic();
        }

        public override AICoreActionResultStruct<BotLogicDecision> GetDecision()
        {
            Stopwatch stopwatch = new Stopwatch();
            stopwatch.Start();

            AICoreActionResultStruct<BotLogicDecision> decision = GetDecisionBackup();
            
            stopwatch.Stop();
            if (stopwatch.ElapsedMilliseconds > 10f)
            {
                Modules.Logger.LogInfo($"Elapsed time: {stopwatch.ElapsedMilliseconds} ms");
                Modules.Logger.LogInfo("TRACER " + tracer);
            }

            return decision;
        }
        public override AICoreActionEndStruct EndHoldPosition()
        {
            AICoreActionEndStruct endHold;
            if (ordersAreHold || allyTactic || (holdTactic && !ordersAreAttack))
                endHold = holderLayer.EndHoldPosition();
            else if (guardTactic)
                endHold = guardLayer.EndHoldPosition();
            else
                endHold = pusherLayer.EndHoldPosition();

            EnemyInfo goalEnemy = botOwner_0.Memory.GoalEnemy;

            if (endHold.Value && sniperTactic && goalEnemy != null && !goalEnemy.IsVisible)
            {
                if (
                    botOwner_0.WeaponManager.Selector.LastEquipmentSlot != EquipmentSlot.FirstPrimaryWeapon &&
                    Utils.Enemy.DistanceProxy(botOwner_0, botOwner_0.GetPlayer.Transform.position) >= Utils.Enemy.ProxyDistance.Mid
                )
                {
                    botOwner_0.WeaponManager.Selector.TryChangeToMain();
                }
            }

            return endHold;
        }

        public override AICoreActionEndStruct EndSuppressFire()
        {
            AICoreActionEndStruct shouldEnd = base.EndSuppressFire();

            if (shouldEnd.Value)
            {
                BotRequest curRequest = botOwner_0.BotRequestController.CurRequest;
                if (curRequest != null && curRequest.BotRequestType == BotRequestType.suppressionFire)
                {
                    curRequest.Complete();
                    grSupport = false;
                    grSuppressTime = 0f;
                }
            }

            return shouldEnd;
        }

        public override AICoreActionEndStruct EndShootFromCover()
        {
            if (guardTactic)
            {
                return guardLayer.EndShootFromCover();
            }
            return base.EndShootFromCover();
        }
        public override AICoreActionEndStruct EndRunToEnemy()
        {
            return commonLayer.EndRunToEnemy();
        }

        public override AICoreActionEndStruct EndGoToPoint()
        {

            return commonLayer.EndGoToPoint();
        }
        public override AICoreActionEndStruct EndRunToCover()
        {
            if (!botOwner_0.Memory.HaveEnemy)
            {
                return new AICoreActionEndStruct("enemy.None", true);
            }

            if (botOwner_0.Memory.GoalEnemy.CanShoot)
            {
                return new AICoreActionEndStruct("enemy.canSh", true);
            }

            return base.EndRunToCover();
        }

        public override AICoreActionEndStruct EndGoToCoverPointTactical()
        {
            if (!botOwner_0.Memory.HaveEnemy)
            {
                return new AICoreActionEndStruct("enemy.None", true);
            }

            if (botOwner_0.Memory.GoalEnemy.CanShoot)
            {
                return new AICoreActionEndStruct("enemy.canSh", true);
            }

            return base.EndGoToCoverPointTactical();
        }

        public override AICoreActionEndStruct EndHeal()
        {
            AICoreActionEndStruct result = commonLayer.EndHeal();

            if (result.Value) wantsToHeal = false;

            return result;
        }

        public override AICoreActionEndStruct EndTakeItem()
        {
            return commonLayer.EndTakeItem();
        }
        public override AICoreActionEndStruct EndFollowerPatrolItem()
        {
            if (!botOwner_0.Memory.HaveEnemy)
                return new AICoreActionEndStruct("enemy.None", true);

            else if (!botOwner_0.Memory.GoalEnemy.IsVisible)
                return base.EndFollowerPatrolItem();
            else
                return new AICoreActionEndStruct("enemy.Present", true);
        }

        public override AICoreActionEndStruct EndDoorOpenRequest()
        {
            InteractableObjects.SetCurDoor(null);
            return new AICoreActionEndStruct("enemy.Present", true);
        }

        public override AICoreActionEndStruct ShallEndCurrentDecision(AICoreActionResultStruct<BotLogicDecision> curDecision)
        {
            if (curDecision.Action == BotLogicDecision.heal
            )
            {
                return commonLayer.EndHeal();
            }

            if (curDecision.Action == BotLogicDecision.suppressGrenade && botOwner_0.WeaponManager.Grenades.ThrowindNow)
            {
                return new AICoreActionEndStruct("grenade.Throw", false);
            }

            if (!botOwner_0.Memory.HaveEnemy)
            {
                return aICoreActionEndStruct;
            }

            // orders changed
            if (
                ordersChanged &&
                (

                    ordersAreAttack ||
                    ordersAreHold ||
                    (
                        !commonLayer.ordersIgnoreReasons.Contains(curDecision.Reason) &&
                        !commonLayer.ordersIgnoreDecisions.Contains(curDecision.Action) &&
                        (
                            !botOwner_0.Memory.HaveEnemy ||
                            !botOwner_0.Memory.GoalEnemy.IsVisible
                        )
                    )
                )
            )
            {
                if (!ordersAreAttack && !ordersAreHold) commonLayer.OrderReset();
                return new AICoreActionEndStruct("orders.Received", true);
            }

            AICoreActionEndStruct? shallEndCommon = commonLayer.ShallEndCurrentDecisionCommon(curDecision);

            if (shallEndCommon.HasValue) return shallEndCommon.Value;

            return base.ShallEndCurrentDecision(curDecision);
        }

        public override void DecisionChanged(AICoreActionResultStruct<BotLogicDecision>? prevDecision, AICoreActionResultStruct<BotLogicDecision> nextDecision)
        {
            commonLayer.DecisionChanged(prevDecision, nextDecision);
        }
        public override CustomNavigationPoint FindPoint(CoverSearchData data, Func<CoverSearchData, CustomNavigationPoint> p, bool checkCurrent)
        {
            if (coverTimer > Time.time) return customNavigationPoint_0;

            coverTimer = 1f + Time.time;

            customNavigationPoint_0 = Covers.FindPoint(botOwner_0, customNavigationPoint_0, 100f);

            return customNavigationPoint_0;
        }

        public void GetClosestCoverPoint(Vector3 centerPosition, float searchRadius, float safeDistance = 5f, Func<CustomNavigationPoint, bool> extraChecks = null)
        {
            customNavigationPoint_0 = Utils.Covers.GetClosestCoverPoint(botOwner_0, centerPosition, searchRadius,5f,extraChecks);
        }
        /** Find the closest safe cover point to the given position, within the given radius **/
        public void GetClosestSafeCoverPoint(Vector3 centerPosition, float safeDistance = 10f)
        {
            customNavigationPoint_0 = commonLayer.GetClosestSafeCoverPoint(centerPosition, safeDistance);
        }

        /** Find closest cover point to pointA between pointA and pointB ensuring it is at minimum safeDistance from danger **/

        /** Find a random cover point at the given position, within the given radius **/
        public CustomNavigationPoint GetCoverPoint(Vector3 centerPosition, float searchRadius)
        {

            if (this.coverTimer > Time.time) return customNavigationPoint_0;

            this.coverTimer = 1f + Time.time;

            CustomNavigationPoint point1 = Covers.GetCoverPoint(botOwner_0, centerPosition, searchRadius);


            customNavigationPoint_0 = point1;
            botOwner_0.Memory.SetCoverPoints(point1);
            return customNavigationPoint_0;

        }

        public void GetApproachablePoint()
        {
            customNavigationPoint_0 = commonLayer.GetApproachableCover();

        }
        /** Find a shoot positionm that is closest to the enemy but at a minimum distance and maximum from the enemy **/
        public void GetClosestAttackCoverPoint(Vector3 centerPosition, float maxDistance = 100f)
        {
            customNavigationPoint_0 = pusherLayer.GetClosestAttackCoverPoint(centerPosition, maxDistance);
        }

        private void GetClosestCoverPointGroup(Vector3 centerPosition, float searchRadius)
        {
            customNavigationPoint_0 = commonLayer.GetClosestCoverPointGroup(centerPosition, searchRadius);
        }
        /** Is point free by the followers group **/
        private bool IsPointFreeGroup(CustomNavigationPoint point)
        {
            if (!HasBoss()) return point.IsFreeById(botOwner_0.Id);

            bool isfree = true;

            foreach (var follower in GetBoss().Followers)
            {
                if (follower.Id != botOwner_0.Id && !point.IsFreeById(follower.Id))
                {
                    isfree = false;
                    break;
                }
            }
            return isfree;

        }

        public float GetNavDistance(Vector3 point)
        {
            return commonLayer.GetNavDistance(point);
        }
    }
}
