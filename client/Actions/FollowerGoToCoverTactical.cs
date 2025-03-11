using EFT;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;

namespace friendlyPMC.Actions
{
    internal class FollowerGoToCoverTactical : GClass216
    {
        public FollowerGoToCoverTactical(BotOwner bot) : base(bot)
        {
        }

        public override void LookSimple()
        {
            CustomNavigationPoint dest = botOwner_0.Memory.CurCustomCoverPoint;
            if(dest != null)
            {
                Vector3 botPos = botOwner_0.GetPlayer.Transform.position;
                Vector3 corner = botOwner_0.Mover.CurrentCornerPoint;

                if (Utils.Covers.IsPointBetween(corner, botPos,dest.Position))
                {
                    gclass471_0.SetVectorToLook(corner - botOwner_0.Position);
                } else
                {
                    gclass471_0.SetVectorToLook(dest.Position - botPos);
                }
            }
            gclass471_0.Update();
        }

    }
}
