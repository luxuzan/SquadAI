using EFT;

using friendlyPMC.Layers;

namespace friendlyPMC.Layers.GoonsLayer
{
    public class BossFollowLayer : FollowerLayer
    {
        public BossFollowLayer(BotOwner bot, int priority) : base(bot, priority)
        {
        }
        public override string Name()
        {
            return "BossFLP";
        }
    }
}