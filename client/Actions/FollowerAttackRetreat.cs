using EFT;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

using StandardBrain = GClass26;

namespace friendlyPMC.Actions
{
    internal class FollowerAttackRetreat : FollowerAttackMove
    {
        public FollowerAttackRetreat(BotOwner bot) : base(bot)
        {
            _autoCover = false;
        }

        public override void UpdateNodeByBrain(StandardBrain data)
        {
            base.UpdateNodeByBrain(data);
        }
    }
}
