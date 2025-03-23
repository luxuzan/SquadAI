using EFT;
using friendlyPMC.Components.Tactics;
using friendlyPMC.Utils;
using System.Collections.Generic;

using StandardBrain = GClass26;

namespace friendlyPMC.Components
{
    /**
     * Ovewrite of the default avoid danger layer to regroup with the boss if needed - this is for BTR case when they run from it
     */
    internal class FollowerAvoidDanger : GClass46
    {

        private FollowerCommonLayer commonLayer;

        bool btrRegroup = false;

        List<string> regroupDecisions = new List<string>
        {
            "moveCloserToBoss",
            "moveCloserToBossFast",
            "regroupToBossFast",
            "regroupToBoss"
        };

        public FollowerAvoidDanger(BotOwner bot, int priority) : base(bot, priority)
        {
            commonLayer = new FollowerCommonLayer(bot, priority);
        }

        public override bool ShallUseNow()
        {
            bool use = base.ShallUseNow();
            if (btrRegroup)
            {
                use = true;
            }


            if (use == false)
            {
                btrRegroup = false;
                if (botOwner_0.Memory.IsUnderFire && !botOwner_0.Memory.HaveEnemy)
                {
                    use = true;
                }
            }

            return use;
        }

        public override AICoreActionResultStruct<BotLogicDecision, StandardBrain> GetDecision()
        {

            BotRequest request = botOwner_0.BotRequestController.CurRequest;

            if (request != null && request.BotRequestType == (BotRequestType)CustomBotRequestType.Regroup)
            {
                btrRegroup = true;
                Utils.Utils.SetTimeout(() =>
                {
                    BotRequest req = botOwner_0.BotRequestController.CurRequest;

                    if (botOwner_0 != null && !botOwner_0.IsDead && botOwner_0.BotState == EBotState.Active && req != null && req.BotRequestType == (BotRequestType)CustomBotRequestType.Regroup)
                    {
                        btrRegroup = false;
                        req.Complete();
                    }

                }, 2500);

                return BotLogicDecisions.RegroupToBoss(botOwner_0);
            }

            if (botOwner_0.Memory.IsUnderFire && !botOwner_0.Memory.IsInCover)
            {
                CustomNavigationPoint customNavigationPoint = Utils.Covers.GetClosestCoverPoint(botOwner_0, botOwner_0.Position, 50f);
                if (customNavigationPoint != null)
                    return new AICoreActionResultStruct<BotLogicDecision, StandardBrain>(BotLogicDecision.runToCover, "runForCover");
            }

            return base.GetDecision();
        }

        public override AICoreActionEndStruct ShallEndCurrentDecision(AICoreActionResultStruct<BotLogicDecision, StandardBrain> curDecision)
        {

            AICoreActionEndStruct result = base.ShallEndCurrentDecision(curDecision);
            if (result.Value && !regroupDecisions.Contains(curDecision.Reason))
            {
                btrRegroup = false;
            }
            return result;
        }
    }
}
