using EFT;
using System;
using UnityEngine;
using friendlyPMC.Components.Tactics;

using StandardBrain = GClass26;

namespace friendlyPMC.Components
{
    /**
     * Ovewrite of the default avoid danger layer to regroup with the boss if needed - this is for BTR case when they run from it
     */
    internal class FollowerAvoidDanger : GClass45
    {
        protected CustomNavigationPoint customNavigationPoint_0;

        private FollowerCommonLayer commonLayer;

        public FollowerAvoidDanger(BotOwner bot, int priority) : base(bot, priority)
        {
            commonLayer = new FollowerCommonLayer(bot, priority);
        }

        public override void OnActivate()
        {
            base.OnActivate();
            commonLayer.OnActivate();
        }

        public override void Dispose()
        {
            base.Dispose();
            commonLayer.Dispose();
        }

        public override AICoreActionResultStruct<BotLogicDecision, StandardBrain> GetDecision()
        {
            float searchRadius = 70f;
            GetCoverPoint(HasBoss() ? GetBoss().Position : botOwner_0.GetPlayer.Transform.position, searchRadius);

            return base.GetDecision();
        }

        public override CustomNavigationPoint FindPoint(CoverSearchData data, Func<CoverSearchData, CustomNavigationPoint> p, bool checkCurrent)
        {
            customNavigationPoint_0 = commonLayer.FindPoint(data, p, checkCurrent);
            return customNavigationPoint_0;
        }

        protected virtual bool HasBoss()
        {
            return commonLayer.HasBoss();
        }

        protected virtual pitAIBossPlayer GetBoss()
        {
            return commonLayer.GetBoss();
        }

        protected virtual void GetCoverPoint(Vector3 centerPosition, float searchRadius)
        {

            customNavigationPoint_0 = commonLayer.GetCoverPoint(centerPosition, searchRadius);

        }
    }
}
