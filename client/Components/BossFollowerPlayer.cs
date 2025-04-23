
using EFT;

using HarmonyLib;

using System;

using friendlyPMC.Components.BossFollower;
using friendlyPMC.Components.FollowerBossFollower;
using friendlyPMC.Actions;

using System.Linq;
using friendlyPMC.Modules;
using System.Collections.Generic;

namespace friendlyPMC.Components
{
    public class BossFollowerPlayer : BotFollowerPlayer
    {

        public BossFollowerPlayer(BotOwner bot, pitAIBossPlayer player, WildSpawnType bossRole) : base(bot, player, false, bossRole)
        {

            NpcMessage.RemoveNpc(bot.ProfileId);

            // when questing with bosses, there will not be any messages from them
            if (player.realPlayer.Side != EPlayerSide.Savage && (!Utils.Props.BossFollowersType.Contains(bossRole) || !Utils.Utils.FlagGet("questGoons")))
                NpcMessage.AddNpc(bot, false, true);

            if (bossRole == WildSpawnType.followerBirdEye)
            {
                settingModif.VisibleDistCoef = 1.2f; // tone down the visibility of BirdEye
            }
        }

        protected override void SetFollowerSettings(BotOwner bot)
        {

            base.SetFollowerSettings(bot);

            bot.Settings.FileSettings.Look.LOOK_THROUGH_GRASS = false;

            bot.Settings.FileSettings.Boss.EFFECT_REGENERATION_PER_MIN = 60f;

            if (bot.IsRole(WildSpawnType.followerBirdEye))
            {
                //bot.Settings.FileSettings.Core.GainSightCoef = 0.1f;
                bot.Settings.FileSettings.Cover.SOUND_TO_GET_SPOTTED = 10f;
                bot.Settings.FileSettings.Cover.SPOTTED_COVERS_RADIUS = 12f;
                bot.Settings.FileSettings.Shoot.LOW_DIST_TO_CHANGE_WEAPON = 30f;
                bot.Settings.FileSettings.Shoot.FAR_DIST_TO_CHANGE_WEAPON = 68f;
                bot.Settings.FileSettings.Shoot.DIST_TO_CHANGE_TO_MAIN = 60f;
                bot.Settings.FileSettings.Aiming.SCATTERING_DIST_MODIF = 0.2f;
                bot.Settings.FileSettings.Aiming.COEF_FROM_COVER = 1f;
                bot.Settings.FileSettings.Aiming.HARD_AIM = 0.9f;
                bot.Settings.FileSettings.Mind.MAX_AGGRO_BOT_DIST = 200f;
                bot.Settings.FileSettings.Look.MAX_VISION_GRASS_METERS = 1.5f;
            }

            bot.Tactic.AggressionChange(-1f);
        }

        public override FollowerBrain GetFollowerBrain(BotOwner bot, pitAIBossPlayer boss)
        {

            if (_botRole == WildSpawnType.bossKnight)
            {
                return new KnightFollowerBrain(bot, boss);
            }

            if (_botRole == WildSpawnType.followerBigPipe)
                return new BigPipeFollowerBrain(bot, boss);

            if (_botRole == WildSpawnType.followerBirdEye)
                return new BirdEyeFollowerBrain(bot, boss);

            return new FollowerBrain(bot, boss);
        }
    }
}
