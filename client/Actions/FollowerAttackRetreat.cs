using EFT;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace friendlyPMC.Actions
{
    internal class FollowerAttackRetreat : FollowerAttackMove
    {
        public FollowerAttackRetreat(BotOwner bot) : base(bot)
        {
            _autoCover = false;
        }

        public override void UpdateNodeByBrain(GClass26 data)
        {
            base.UpdateNodeByBrain(data);
        }
    }
}
