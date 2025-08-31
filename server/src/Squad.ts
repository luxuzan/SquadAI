import { DependencyContainer, inject, Lifecycle } from "tsyringe";
import fs from "fs";
import { DatabaseServer } from "@spt/servers/DatabaseServer";

import { BotController } from "@spt/controllers/BotController";

import { IBotConfig } from "@spt/models/spt/config/IBotConfig";

import { ILogger } from "@spt/models/spt/utils/ILogger";

import { IBotType, IDifficultyCategories } from "@spt/models/eft/common/tables/IBotType";

import { ImageRouter } from "@spt/routers/ImageRouter";

import { MailSendService } from "@spt/services/MailSendService";

import type { StaticRouterModService } from "@spt/services/mod/staticRouter/StaticRouterModService";

import path from "path";
import { RouteAction } from "@spt/di/Router";
import { HttpResponseUtil } from "@spt/utils/HttpResponseUtil";

import { IUserDialogInfo } from "@spt/models/eft/profile/IUserDialogInfo";

import { DialogueController } from "@spt/controllers/DialogueController";

import { MatchCallbacks } from "@spt/callbacks/MatchCallbacks";
import { DialogueCallbacks } from "@spt/callbacks/DialogueCallbacks";

import { RandomUtil } from "@spt/utils/RandomUtil";
import { BotGenerator } from "@spt/generators/BotGenerator";
import { IBotBase, ISkills } from "@spt/models/eft/common/tables/IBotBase";
import { IBotGenerationDetails } from "@spt/models/spt/bots/BotGenerationDetails";

import { ISendMessageDetails } from "@spt/models/spt/dialog/ISendMessageDetails";
import { MessageType } from "@spt/models/enums/MessageType";

import { ProfileHelper } from "@spt/helpers/ProfileHelper";
import { ProfileController } from "@spt/controllers/ProfileController";

import { IGenerateBotsRequestData } from "@spt/models/eft/bot/IGenerateBotsRequestData";
import { LocaleService } from "@spt/services/LocaleService";

import { IBots } from "@spt/models/spt/bots/IBots";
import { DatabaseService } from "@spt/services/DatabaseService";
import { ConfigServer } from "@spt/servers/ConfigServer";
import { ConfigTypes } from "@spt/models/enums/ConfigTypes";

import { ITraderConfig } from "@spt/models/spt/config/ITraderConfig";

import { KnightTrader, GeneralTrader } from "./Trader";

import { IRagfairConfig } from "@spt/models/spt/config/IRagfairConfig";

import { PreSptModLoader } from "@spt/loaders/PreSptModLoader";
import { JsonUtil } from "@spt/utils/JsonUtil";

import { KnightChatBot } from "./KnightChat";
import { IGetBodyResponseData } from "@spt/models/eft/httpResponse/IGetBodyResponseData";
import { NotificationSendHelper } from "@spt/helpers/NotificationSendHelper";
import { IGetFriendListDataResponse } from "@spt/models/eft/dialog/IGetFriendListDataResponse";
import { ItemTpl } from "@spt/models/enums/ItemTpl";

import { ImporterUtil } from "@spt/utils/ImporterUtil";

import { PitQuestItemEventRouter, Quests } from "./Quests";
import { QuestItemEventRouter } from "@spt/routers/item_events/QuestItemEventRouter";
import { IPmcData } from "@spt/models/eft/common/IPmcData";

import { BigPipeChatBot } from "./BigPipeChat";
import { BirdEyeChatBot } from "./BirdEyeChat";

import { IGetOtherProfileRequest } from "@spt/models/eft/profile/IGetOtherProfileRequest";

import { GameCallbacks } from "@spt/callbacks/GameCallbacks";
import { IEmptyRequestData } from "@spt/models/eft/common/IEmptyRequestData";

import { loadRecursive, objectCopy, objectForEach } from "./Utils";
import { IGetRaidConfigurationRequestData } from "@spt/models/eft/match/IGetRaidConfigurationRequestData";
import { IAdditionalHostilitySettings } from "@spt/models/eft/common/ILocationBase";
import { HashUtil } from "@spt/utils/HashUtil";
import { SaveServer } from "@spt/servers/SaveServer";
import { SquadChatBot } from "./SquadChat";
import { IMatchGroupPlayerRemoveRequest } from "@spt/models/eft/match/IMatchGroupPlayerRemoveRequest";
import { IDeleteFriendRequest } from "@spt/models/eft/dialog/IDeleteFriendRequest";
import { GameController } from "@spt/controllers/GameController";
import { IAcceptFriendRequestData, IDeclineFriendRequestData } from "@spt/models/eft/dialog/IAcceptFriendRequestData";
import { IGetOtherProfileResponse } from "@spt/models/eft/profile/IGetOtherProfileResponse";
import { EquipmentSlots } from "@spt/models/enums/EquipmentSlots";

class friendlyPMC {
	config = {
		friendlyPMC: false,
		badGuy: false,
		armbands: true,
		englishBear: true,
	};

	lang: { [key: string]: any } = {};

	Logger: ILogger;
	Bots: IBotConfig;
	mailSendService: MailSendService;
	notificationSendHelper: NotificationSendHelper;
	LocaleService: LocaleService;

	randomUtil: RandomUtil;
	hashUtil: HashUtil;
	matchCallbacks: MatchCallbacks;
	preSptModLoader: PreSptModLoader;

	knightTrader: KnightTrader;
	generalTrader: GeneralTrader;

	knightBot: KnightChatBot;
	bigPipeBot: BigPipeChatBot;
	birdEyeBot: BirdEyeChatBot;

	squadBot: SquadChatBot;

	profileHelper: ProfileHelper;

	databaseService: DatabaseService;
	databaseServer: DatabaseServer;

	questItemEvent: PitQuestItemEventRouter;

	httpResponseUtil: HttpResponseUtil;

	dependencyContainer: DependencyContainer;

	private _StringFormat(str: string, ...values: string[]) {
		return str.replace(/\{(\d+)\}/g, function (match, number) {
			return typeof values[number] != "undefined" && values[number] !== null ? values[number] : match;
		});
	}

	botsTable: IBots;

	mydb: { [key: string]: any };
	myDBFolder = "";

	modFolderName: string;

	private _hostilitySettings: { [key: string]: IAdditionalHostilitySettings[] } = {};

	private _raidGroups: { [key: string]: string[] } = {};
	private _raidScavs: { [key: string]: IBotBase[] } = {};
	private _raidBoses: { [key: string]: IBotBase[] } = {};

	private _bearVoices: { [key: string]: number } = {};

	preSptLoad(container: DependencyContainer) {
		this.dependencyContainer = container;
		this.Logger = container.resolve("WinstonLogger");
		this.mailSendService = container.resolve("MailSendService");
		this.notificationSendHelper = container.resolve("NotificationSendHelper");
		this.LocaleService = container.resolve("LocaleService");
		this.matchCallbacks = container.resolve("MatchCallbacks");

		const configServer = container.resolve<ConfigServer>("ConfigServer");

		const databaseService = container.resolve<DatabaseService>("DatabaseService");
		this.databaseService = databaseService;

		const preSptModLoader: PreSptModLoader = container.resolve<PreSptModLoader>("PreSptModLoader");
		this.preSptModLoader = preSptModLoader;

		const imageRouter: ImageRouter = container.resolve("ImageRouter");
		const traderConfig: ITraderConfig = configServer.getConfig<ITraderConfig>(ConfigTypes.TRADER);
		const ragfairConfig = configServer.getConfig<IRagfairConfig>(ConfigTypes.RAGFAIR);
		const jsonUtil: JsonUtil = container.resolve<JsonUtil>("JsonUtil");

		const botGenerator = container.resolve<BotGenerator>("BotGenerator");
		const botController = container.resolve<BotController>("BotController");

		const profileHelper = container.resolve<ProfileHelper>("ProfileHelper");
		this.profileHelper = profileHelper;

		const dialogueController = container.resolve<DialogueController>("DialogueController");

		const staticRouterModService = container.resolve<StaticRouterModService>("StaticRouterModService");
		const httpResponseUtil = container.resolve<HttpResponseUtil>("HttpResponseUtil");
		const randomUtil = container.resolve<RandomUtil>("RandomUtil");

		this.randomUtil = randomUtil;
		this.hashUtil = container.resolve<HashUtil>("HashUtil");
		this.httpResponseUtil = httpResponseUtil;

		// patch generateBot so that the Goons have meds
		this.generateBot = this.generateBot.bind(this);
		container.afterResolution(
			"BotGenerator",
			(_t, result: BotGenerator) => {
				if (!this.originalGenerateBot) {
					this.originalGenerateBot = result["generateBot"].bind(result);

					result["generateBot"] = this.generateBot;
				}
			},
			{ frequency: "Always" }
		);
		// patch getOtherProfile so that we can show our followers when "viewing other profiles"
		this.getOtherProfile = this.getOtherProfile.bind(this);
		container.afterResolution(
			"ProfileController",
			(_t, result: ProfileController) => {
				if (!this.originalGetOtherProfile) {
					this.originalGetOtherProfile = result.getOtherProfile.bind(result);
				}

				result.getOtherProfile = this.getOtherProfile;
			},
			{ frequency: "Always" }
		);
		// patch handleItemEvent so that we can handle our custom events
		this.handleItemEvent = this.handleItemEvent.bind(this);
		container.afterResolution(
			"QuestItemEventRouter",
			(_t, result: QuestItemEventRouter) => {
				if (!this.originalHandleItemEvent) {
					this.originalHandleItemEvent = result.handleItemEvent.bind(result);

					result.handleItemEvent = this.handleItemEvent;
				}
			},
			{ frequency: "Always" }
		);
		// patch launcher login to handle our custom quests
		this.gameStart = this.gameStart.bind(this);
		container.afterResolution(
			"GameCallbacks",
			(_t, result: GameCallbacks) => {
				if (!this.originalGameStart) {
					this.originalGameStart = result.gameStart.bind(result);

					result.gameStart = this.gameStart;
				}
			},
			{ frequency: "Always" }
		);

		this.removePlayerFromGroup = this.removePlayerFromGroup.bind(this);
		container.afterResolution(
			"MatchCallbacks",
			(_t, result: MatchCallbacks) => {
				if (!this.originalRemovePlayerFromGroup) {
					this.originalRemovePlayerFromGroup = result.removePlayerFromGroup.bind(result);

					result.removePlayerFromGroup = this.removePlayerFromGroup;
				}
			},
			{ frequency: "Always" }
		);

		this.deleteFriend = this.deleteFriend.bind(this);
		this.declineFriendRequest = this.declineFriendRequest.bind(this);
		this.acceptFriendRequest = this.acceptFriendRequest.bind(this);
		this.listInbox = this.listInbox.bind(this);
		container.afterResolution(
			"DialogueCallbacks",
			(_t, result: DialogueCallbacks) => {
				if (!this.originalDeleteFriend) {
					this.originalDeleteFriend = result.deleteFriend.bind(result);

					result.deleteFriend = this.deleteFriend;
				}

				if (!this.originalDeclineFriendRequest) {
					this.originalDeclineFriendRequest = result.declineFriendRequest.bind(result);
					result.declineFriendRequest = this.declineFriendRequest;
				}

				if (!this.originalAcceptFriendRequest) {
					this.originalAcceptFriendRequest = result.acceptFriendRequest.bind(result);
					result.acceptFriendRequest = this.acceptFriendRequest;
				}

				if (!this.originalListInbox) {
					this.originalListInbox = result.listInbox.bind(result);
					result.listInbox = this.listInbox;
				}
			},
			{ frequency: "Always" }
		);

		staticRouterModService.registerStaticRouter(
			"friendlyPMC",
			[
				new RouteAction("/singleplayer/returnitems", (url: string, info: any, sessionID: string, output: string): any => {
					let member = this.squadBot.getDeliveryBot();

					const details: ISendMessageDetails = {
						recipientId: sessionID,
						sender: MessageType.USER_MESSAGE,
						senderDetails: member,
						//@prettier-ignore
						messageText: randomUtil.getArrayValue(this.lang.returnItems),
					};

					// Add items to message - recreation of sendMessageToPlayer in order to insert the NPC as a user
					if (info.items?.length > 0) {
						details.items = info.items;
						details.itemsMaxStorageLifetimeSeconds = 86400;

						// Get dialog, create if doesn't exist
						const senderDialog = this.mailSendService["getDialog"](details);

						senderDialog.Users = senderDialog.Users || [];
						senderDialog.Users.push(member); // insertion is here

						// Flag dialog as containing a new message to player
						senderDialog.new++;

						// Craft message
						const message = this.mailSendService["createDialogMessage"](senderDialog._id, details);

						// Create items array
						// Generate item stash if we have rewards.
						const itemsToSendToPlayer = this.mailSendService["processItemsBeforeAddingToMail"](senderDialog.type, details);

						// If there's items to send to player, flag dialog as containing attachments
						if ((itemsToSendToPlayer.data?.length ?? 0) > 0) {
							senderDialog.attachmentsNew += 1;
						}

						// Store reward items inside message and set appropriate flags inside message
						this.mailSendService["addRewardItemsToMessage"](message, itemsToSendToPlayer, details.itemsMaxStorageLifetimeSeconds);

						// Add message to dialog
						senderDialog.messages.push(message);

						// Send message off to player so they get it in client
						const notificationMessage = this.mailSendService["notifierHelper"].createNewMessageNotification(message);
						this.mailSendService["notificationSendHelper"].sendMessage(details.recipientId, notificationMessage);
					}

					return httpResponseUtil.emptyResponse();
				}),

				new RouteAction("/singleplayer/teamescaped", (url: string, info: any, sessionID: string, output: string): any => {
					const member: IUserDialogInfo & {
						SquadInfo: {
							Mate: boolean;
							AllyBoss?: string;
							Partial?: boolean;
							Lost?: string[];
						};
					} = info.member;

					let lostMembers = "";
					let message = this.lang.friendlyEscaped;

					if (member.SquadInfo.Mate) {
						message = this.lang.teamEscaped;
						if (member.SquadInfo.Partial) {
							message = this.lang.teamSomeEscaped;
							if (member.SquadInfo.Lost.length < 3) {
								lostMembers = member.SquadInfo.Lost.map((name, i) => {
									if (i > 0) {
										if (i == member.SquadInfo.Lost.length - 1) {
											return ` and ${name}`;
										} else {
											return `, ${name}`;
										}
									} else {
										return name;
									}
								}).join("");
							} else lostMembers = "the others";
						}
					}

					let notice = this._StringFormat(randomUtil.getArrayValue(message), lostMembers);

					this.mailSendService["notificationSendHelper"].sendMessageToPlayer(sessionID, member, notice, MessageType.USER_MESSAGE);

					return httpResponseUtil.emptyResponse();
				}),

				new RouteAction("/singleplayer/autoteam", (url: string, info: any, sessionID: string, output: string): any => {
					const ids = this.squadBot.getAutoInviteSquad(sessionID);
					return httpResponseUtil.noBody(ids);
				}),

				new RouteAction("/singleplayer/pendingauto", (url: string, info: any, sessionID: string, output: string): any => {
					return httpResponseUtil.noBody(this.squadBot.getPendingAutoInviteSquad());
				}),

				new RouteAction("/client/raid/pitconfig", (url: string, info: { Config: { friendlyPMC: boolean; badGuy: boolean; englishBear: boolean; pmcArmbands: boolean; location: string } }, sessionID: string, output: string): any => {
					this.config.armbands = info.Config.pmcArmbands;

					this.config.friendlyPMC = info.Config.friendlyPMC;
					this.config.badGuy = info.Config.badGuy;
					this.config.englishBear = info.Config.englishBear;

					if (this.config.armbands) {
						const armbandColors: Record<string, string> = {
							blue: ItemTpl.ARMBAND_BLUE,
							red: ItemTpl.ARMBAND_RED,
						};

						for (const botType in this.botsTable.types) {
							const bot = this.botsTable.types[botType];
							const equipmentArmband: Record<string, number> = {};
							switch (botType) {
								case "assaultgroup":
								case "usec":
									bot.chances.equipment.ArmBand = 100;
									equipmentArmband[armbandColors.blue] = 1;
									bot.inventory.equipment.ArmBand = equipmentArmband;
									break;
								case "bear":
									bot.chances.equipment.ArmBand = 100;
									equipmentArmband[armbandColors.red] = 1;
									bot.inventory.equipment.ArmBand = equipmentArmband;
									break;
							}
						}
					}

					// ensure we go back to original voices if switching from English Bear to non-English Bear mid-session
					if (!this._bearVoices) {
						objectForEach(this.botsTable.types["bear"].appearance.voice, (v, k) => {
							this._bearVoices[k] = v;
						});
					}

					if (this.config.englishBear) {
						this.botsTable.types["bear"].appearance.voice = {
							Bear_1_Eng: 1,
							Bear_2_Eng: 1,
						};
					} else {
						this.botsTable.types["bear"].appearance.voice = this._bearVoices;
					}

					return httpResponseUtil.noBody(Object.assign({}, this.squadBot.getScavSett(sessionID)));
				}),
				new RouteAction("/client/game/bot/followergenerate", (url: string, info: { Info?: IGenerateBotsRequestData; ScavId?: string; MemberId?: string; Custom?: { English?: boolean; Health?: number } }, sessionID: string, output: string): any => {
					const custom = info?.Custom;

					const pmcProfile = profileHelper.getPmcProfile(sessionID);

					const AimAdjust = (skills: ISkills) => {
						let aimdrill = skills.Common.find(s => s.Id == "AimDrills");
						if (!aimdrill) {
							aimdrill = {
								Id: "AimDrills",
								Progress: 0,
								PointsEarnedDuringSession: 0,
								LastAccess: 0,
							};
							skills.Common.push(aimdrill);
						}
						aimdrill.Progress = Math.max(4500, aimdrill.Progress);
					};

					const healthAdjust = (bot: IBotBase) => {
						let health = objectCopy(bot.Health.BodyParts);
						objectForEach(bot.Health.BodyParts, (part, key) => {
							part.Health.Maximum = part.Health.Maximum * custom.Health;
							part.Health.Current = part.Health.Maximum;
						});
						// ensure bot has the old health after modification
						setTimeout(() => {
							objectForEach(bot.Health.BodyParts, (part, key) => {
								part.Health.Maximum = health[key].Health.Maximum;
								part.Health.Current = health[key].Health.Maximum;
							});
						}, 200);
					};

					if (info.MemberId) {
						const raidSquad = this.squadBot.getRaidSquad(sessionID);
						const member = raidSquad.find(m => m.aid.toString() == info.MemberId);
						if (!member) return httpResponseUtil.emptyResponse();
						// health change - ensure health is adjusted during transits when bot profile is refreshed from database
						if (custom?.Health) {
							healthAdjust(member);
						}
						AimAdjust(member.Skills);

						return httpResponseUtil.getBody([member]);
					} else if (info.ScavId && this._raidScavs[sessionID]) {
						const scav = this._raidScavs[sessionID].find(s => s.aid.toString() == info.ScavId);
						if (scav) {
							// health change - ensure health is adjusted during transits when bot profile is temporarily stored in _raidScavs
							if (custom?.Health) {
								healthAdjust(scav);
							}
							return httpResponseUtil.getBody([scav]);
						}
					}

					const conditionPromises: IBotBase[] = [];

					for (const condition of info.Info.conditions) {
						if (["bossKnight", "followerBigPipe", "followerBirdEye"].includes(condition.Role) && this._raidBoses[sessionID]) {
							const existingBot = this._raidBoses[sessionID].find(b => b.Info.Settings.Role == condition.Role);
							if (existingBot) {
								// health change - ensure health is adjusted during transits when bot profile is temporarily stored in _raidBoses
								if (custom?.Health) {
									healthAdjust(existingBot);
								}
								conditionPromises.push(existingBot);
								continue;
							}
						}

						const raidSettings = botController["getMostRecentRaidSettings"]();

						const botGenerationDetails = botController["getBotGenerationDetailsForWave"](condition, pmcProfile, false, raidSettings, botController["botConfig"].presetBatch[condition.Role], botController["botHelper"].isBotPmc(condition.Role));

						botGenerationDetails.playerLevel = pmcProfile.Info.Level;
						botGenerationDetails.botRelativeLevelDeltaMax = 5;
						botGenerationDetails.botRelativeLevelDeltaMin = 5;

						const preparedBotBase = botGenerator["getPreparedBotBase"](
							botGenerationDetails.eventRole ?? botGenerationDetails.role, // Use eventRole if provided,
							pmcProfile.Info.Side,
							botGenerationDetails.botDifficulty
						);

						const botRole = botGenerationDetails.isPmc
							? pmcProfile.Info.Side // use side to get usec.json or bear.json when bot will be PMC
							: botGenerationDetails.role;
						const botJsonTemplateClone = botController["cloner"].clone(botController["botHelper"].getBotTemplate(botRole));

						// FIKA is not always spawning ARM bands for followers
						if (this.config.armbands && botGenerationDetails.isPmc) {
							botJsonTemplateClone.chances.equipment.ArmBand = 100;

							if (pmcProfile.Info.Side.toLowerCase() == "bear") {
								botJsonTemplateClone.inventory.equipment.ArmBand[ItemTpl.ARMBAND_RED] = 1;
							} else {
								botJsonTemplateClone.inventory.equipment.ArmBand[ItemTpl.ARMBAND_BLUE] = 1;
							}
						}

						if (botGenerationDetails.isPmc && custom) {
							if (custom.English && pmcProfile.Info.Side.toLowerCase() == "bear") {
								botJsonTemplateClone.appearance.voice = {};
								botJsonTemplateClone.appearance.voice["Bear_1_Eng"] = 1;
								botJsonTemplateClone.appearance.voice["Bear_2_Eng"] = 1;
								preparedBotBase.Info.Voice = this.randomUtil.getArrayValue(["Bear_1_Eng", "Bear_2_Eng"]);
							}
						}

						const bot = botGenerator["generateBot"](sessionID, preparedBotBase, botJsonTemplateClone, botGenerationDetails);
						// health change
						if (custom?.Health) {
							healthAdjust(bot);
						}

						if (botGenerationDetails.isPmc) {
							// force English voice for Bears
							if (custom.English && bot.Info.Side.toLowerCase() == "bear") {
								bot.Info.Voice = this.randomUtil.getArrayValue(["Bear_1_Eng", "Bear_2_Eng"]);
							}
						}

						// skills adjustment

						AimAdjust(bot.Skills);

						const skillsToAdjust = ["Health", "Vitality", "HeavyVests", "LightVests", "StressResistance"];

						const botLevel = bot.Info.Level;

						const maxHealth = 5100;
						const maxVitality = 5100;
						const maxHeavy = 5100;
						const maxLight = 5100;
						const maxStress = 5100;

						const healthIncrement = 40;
						const vitalityIncrement = 30;
						const heavyIncrement = 20;
						const lightIncrement = 20;

						const stressIncrement = 20;

						skillsToAdjust.forEach(skill => {
							let botSkill = bot.Skills.Common.find(s => s.Id == skill);

							if (!botSkill) {
								botSkill = {
									Id: skill,
									Progress: 0,
								};
								bot.Skills.Common.push(botSkill);
							}

							switch (skill) {
								case "Health":
									botSkill.Progress = Math.min(Math.max(botSkill.Progress, 0 + healthIncrement * botLevel), maxHealth);
									break;
								case "Vitality":
									botSkill.Progress = Math.min(Math.max(botSkill.Progress, 0 + vitalityIncrement * botLevel), maxVitality);
									break;
								case "HeavyVests":
									botSkill.Progress = Math.min(Math.max(botSkill.Progress, 0 + heavyIncrement * botLevel), maxHeavy);
									break;
								case "LightVests":
									botSkill.Progress = Math.min(Math.max(botSkill.Progress, 0 + lightIncrement * botLevel), maxLight);
									break;
								case "StressResistance":
									botSkill.Progress = Math.min(Math.max(botSkill.Progress, 0 + stressIncrement * botLevel), maxStress);
									break;
							}
						});

						if (condition.Role == "bossKnight" || condition.Role == "followerBigPipe") {
							let RecoilControl = bot.Skills.Common.find(s => s.Id == "RecoilControl");
							if (!RecoilControl) {
								RecoilControl = {
									Id: "RecoilControl",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(RecoilControl);
							}

							RecoilControl.Progress = Math.max(4800, RecoilControl.Progress);

							// ensure bosses have pristine weapons
							bot.Inventory.items.forEach(item => {
								if ([EquipmentSlots.FIRST_PRIMARY_WEAPON, EquipmentSlots.SECOND_PRIMARY_WEAPON, EquipmentSlots.HOLSTER].includes(item.slotId as any) && item.upd?.Repairable) {
									item.upd.Repairable.Durability = 100;
									item.upd.Repairable.MaxDurability = 100;
								}
							});
						}

						if (condition.Role == "bossKnight") {
							let Assault = bot.Skills.Common.find(s => s.Id == "Assault");
							if (!Assault) {
								Assault = {
									Id: "Assault",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(Assault);
							}

							Assault.Progress = Math.max(5000, Assault.Progress);
						} else if (condition.Role == "followerBigPipe") {
							let SMG = bot.Skills.Common.find(s => s.Id == "SMG");
							if (!SMG) {
								SMG = {
									Id: "SMG",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(SMG);
							}

							SMG.Progress = Math.max(5000, SMG.Progress);

							let Launcher = bot.Skills.Common.find(s => s.Id == "Launcher");
							if (!Launcher) {
								Launcher = {
									Id: "Launcher",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(Launcher);
							}

							Launcher.Progress = Math.max(5000, Launcher.Progress);
						} else if (condition.Role == "followerBirdEye") {
							let BotSound = bot.Skills.Common.find(s => s.Id == "BotSound");
							if (!BotSound) {
								BotSound = {
									Id: "BotSound",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(BotSound);
							}

							BotSound.Progress = 3100;

							let Sniper = bot.Skills.Common.find(s => s.Id == "Sniper");
							if (!Sniper) {
								Sniper = {
									Id: "Sniper",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(Sniper);
							}

							Sniper.Progress = 5100;

							let AimMaster = bot.Skills.Common.find(s => s.Id == "AimMaster");
							if (!AimMaster) {
								AimMaster = {
									Id: "AimMaster",
									Progress: 0,
									PointsEarnedDuringSession: 0,
									LastAccess: 0,
								};
								bot.Skills.Common.push(AimMaster);
							}
							AimMaster.Progress = 5100;

							let AimDrills = bot.Skills.Common.find(s => s.Id == "AimDrills"); // already ensured to be present because of AimAdjust being called
							AimDrills.Progress = 5100;
						}

						if (!botGenerationDetails.isPmc && !["bossKnight", "followerBigPipe", "followerBirdEye"].includes(condition.Role)) {
							this._raidScavs[sessionID] = this._raidScavs[sessionID] || [];
							this._raidScavs[sessionID].push(bot);
						} else if (["bossKnight", "followerBigPipe", "followerBirdEye"].includes(condition.Role)) {
							this._raidBoses[sessionID] = this._raidBoses[sessionID] || [];
							this._raidBoses[sessionID].push(bot);
						}

						conditionPromises.push(bot);
					}
					const res = httpResponseUtil.getBody(conditionPromises);

					return res;
				}),

				new RouteAction("/client/game/bot/followerdetails", (url: string, info: any, sessionID: string, output: string): any => {
					return httpResponseUtil.noBody(this.squadBot.getBotsDetails(sessionID));
				}),
				new RouteAction("/client/game/bot/followercustoms", (url: string, info: { Aid: string }, sessionID: string, output: string): any => {
					return httpResponseUtil.noBody(this.squadBot.getBotCustomizationOptions(sessionID, info.Aid));
				}),

				new RouteAction("/client/game/bot/followertactic", (url: string, info: { aid: string; tactic: string }, sessionID: string, output: string): any => {
					this.squadBot.setBotTactic(sessionID, info.aid, info.tactic);
					return httpResponseUtil.emptyResponse();
				}),
				new RouteAction("/client/game/bot/followerequip", (url: string, info: { aid: string; equipment: string }, sessionID: string, output: string): any => {
					this.squadBot.setBotEquipment(sessionID, info.aid, info.equipment);
					return httpResponseUtil.emptyResponse();
				}),
				new RouteAction("/client/game/bot/followersuit", (url: string, info: { aid: string; suit: string[] }, sessionID: string, output: string): any => {
					this.squadBot.setBotSuit(sessionID, info.aid, info.suit);
					return httpResponseUtil.emptyResponse();
				}),
				new RouteAction("/client/game/bot/followerchars", (url: string, info: { Aid: string; Id: string; Type: string }, sessionID: string, output: string): any => {
					this.squadBot.setBotChars(sessionID, info.Aid, info.Id, info.Type);
					return httpResponseUtil.emptyResponse();
				}),
				new RouteAction("/client/game/bot/followerprogress", (url: string, info: { Aid: string; BotExperienceSession: number; Skills: any }[], sessionID: string, output: string): any => {
					if (Array.isArray(info)) {
						info.forEach(dt => {
							this.squadBot.updateBotProfile(sessionID, dt.Aid, {
								Skills: dt.Skills,
								Experience: dt.BotExperienceSession,
							});
						});
					}
					return httpResponseUtil.emptyResponse();
				}),
				new RouteAction("/client/game/bot/recruit", (url: string, info: { Ids: string[] }, sessionID: string, output: string): any => {
					info.Ids.forEach(id => this.squadBot.recruitBot(sessionID, id));
					return httpResponseUtil.emptyResponse();
				}),

				new RouteAction("/singleplayer/pitlang", (url: string, info: any, sessionID: string, output: string): any => {
					const lang = objectCopy(this.lang);
					delete lang.squadManager;

					return httpResponseUtil.noBody(lang);
				}),
				new RouteAction("/singleplayer/pitprogress", (url: string, info: any, sessionID: string, output: string): any => {
					if (!this.mydb.progress || !this.mydb.progress[sessionID]) {
						return httpResponseUtil.emptyResponse();
					}
					return httpResponseUtil.noBody(this.mydb.progress[sessionID]);
				}),

				new RouteAction("/client/raid/pitabort", (url: string, info: any, sessionID: string, output: string): any => {
					this.squadBot.clearRaidSquad(sessionID);
					this._raidGroups[sessionID] = [];
					this._raidScavs[sessionID] = [];
					this._raidBoses[sessionID] = [];
					return httpResponseUtil.emptyResponse();
				}),

				new RouteAction("/singleplayer/pitraidend", (url: string, info: any, sessionID: string, output: string): any => {
					this.squadBot.clearRaidSquad(sessionID);
					this._raidGroups[sessionID] = [];
					this._raidScavs[sessionID] = [];
					this._raidBoses[sessionID] = [];
					this.squadBot.recruitNotice(sessionID);
					return httpResponseUtil.emptyResponse();
				}),

				new RouteAction("/client/match/group/invite/send", async (url: string, info: any, sessionID: string, output: string): Promise<IGetBodyResponseData<string>> => {
					const aid = info.to;
					const knightFriend = this.knightBot;
					const pipeFriend = this.bigPipeBot;
					const birdEyeFriend = this.birdEyeBot;
					setTimeout(() => {
						this._raidGroups[sessionID] = this._raidGroups[sessionID] || [];
						let added = false;
						if (aid == knightFriend.getChatBot().aid) {
							added = knightFriend.acceptInvite(sessionID, this._raidGroups[sessionID]);
						} else if (aid == pipeFriend.getChatBot().aid) {
							added = pipeFriend.acceptInvite(sessionID, this._raidGroups[sessionID]);
						} else if (aid == birdEyeFriend.getChatBot().aid) {
							added = birdEyeFriend.acceptInvite(sessionID, this._raidGroups[sessionID]);
						} else {
							added = this.squadBot.acceptInvite(sessionID, aid, this._raidGroups[sessionID], knightFriend.allowedGrouPlayers);
						}
						if (added) this._raidGroups[sessionID].push(aid);
					}, 1000);

					return this.matchCallbacks.sendGroupInvite(url, info, sessionID);
				}),
				new RouteAction("/client/friend/list", async (url: string, info: any, sessionID: string, output: string): Promise<IGetBodyResponseData<IGetFriendListDataResponse>> => {
					const list = dialogueController.getFriendList(sessionID);

					const profile = profileHelper.getPmcProfile(sessionID);

					// Fika is removing the Squad from the friend list, so we need to add them back
					let friend = this.squadBot.getChatBot();
					if (list.Friends.findIndex(f => f.aid == friend.aid) == -1) {
						list.Friends.push(friend);
					}
					this.squadBot.getSquadList(sessionID).forEach(squad => {
						if (list.Friends.findIndex(f => f.aid == squad.aid) == -1) {
							list.Friends.push({
								_id: squad._id,
								aid: squad.aid,
								Info: {
									Nickname: squad.Info.Nickname,
									Side: squad.Info.Side,
									Level: squad.Info.Level,
									MemberCategory: squad.Info.MemberCategory,
									SelectedMemberCategory: squad.Info.SelectedMemberCategory,
								},
								//@ts-ignore
								GameVersion: squad.GameVersion,
							});
						}
					});

					if (!this.knightTrader.traderEnabled) {
						return httpResponseUtil.getBody(list);
					}

					const knightTrader = profile.TradersInfo[this.knightTrader.traderId];

					try {
						const knightFriend = this.knightBot;
						const bigPipeFriend = this.bigPipeBot;
						const birdEyeFriend = this.birdEyeBot;
						// Fika is removing Knight from the friend list, so we need to add him back
						let friend = knightFriend.getChatBot();
						if (list.Friends.findIndex(f => f.aid == friend.aid) == -1) {
							list.Friends.push(friend);
						}
						// Fika is removing BigPipe from the friend list, so we need to add him back
						friend = bigPipeFriend.getChatBot();
						if (list.Friends.findIndex(f => f.aid == friend.aid) == -1) {
							list.Friends.push(friend);
						}
						// Fika is removing BirdEye from the friend list, so we need to add him back
						friend = birdEyeFriend.getChatBot();
						if (list.Friends.findIndex(f => f.aid == friend.aid) == -1) {
							list.Friends.push(friend);
						}

						// check what quests the player has completed to know if we allow the Goons to be in his friend list
						let hasKnightQuest = false;
						let hasBigPipeQuest = false;
						let hasBirdEyeQuest = false;
						profile.Quests.forEach(quest => {
							if (quest.qid == "6775d9957e2dbcb3bd0a02c7" && quest.status == 4) {
								hasKnightQuest = true;
							}
							if (["67768936fa281ca31708b17c"].includes(quest.qid) && quest.status == 4) {
								hasBigPipeQuest = true;
							}

							if (["67768a41fa281ca31708b182"].includes(quest.qid) && quest.status == 4) {
								hasBirdEyeQuest = true;
							}
						});

						// low standing will result in the rest of the goons not being available
						if (knightTrader.standing < 0.5) {
							hasBigPipeQuest = false;
							hasBirdEyeQuest = false;
						}

						if (!hasKnightQuest) {
							list.Friends = list.Friends.filter(friend => friend._id != knightFriend.getChatBot()._id);
						}
						if (!hasBigPipeQuest) {
							list.Friends = list.Friends.filter(friend => friend._id != bigPipeFriend.getChatBot()._id);
						}

						if (!hasBirdEyeQuest) {
							list.Friends = list.Friends.filter(friend => friend._id != birdEyeFriend.getChatBot()._id);
						}
					} catch (e) {
						this.Logger.error("friendlyPMC: Error in friend list: " + e);
					}

					return httpResponseUtil.getBody(list);
				}),
				new RouteAction("/client/match/raid/ready", async (url: string, info: any, sessionID: string, output: string): Promise<any> => {
					return httpResponseUtil.getBody(true);
				}),
				new RouteAction("/client/match/raid/not-ready", async (url: string, info: any, sessionID: string, output: string): Promise<any> => {
					return httpResponseUtil.getBody(true);
				}),
			],
			"custom-static-friendly-pmc"
		);

		container.register<PitQuestItemEventRouter>("PitQuestItemEventRouter", { useClass: PitQuestItemEventRouter }, { lifecycle: Lifecycle.Singleton });
		this.questItemEvent = container.resolve<PitQuestItemEventRouter>("PitQuestItemEventRouter");
		const folder = path.basename(path.dirname(__dirname));
		this.modFolderName = folder;
		this.knightTrader = new KnightTrader(folder, preSptModLoader, imageRouter, traderConfig, ragfairConfig, jsonUtil);
	}

	postDBLoad(container: DependencyContainer) {
		const configServer = container.resolve<ConfigServer>("ConfigServer");

		const Bots = configServer.getConfig<IBotConfig>(ConfigTypes.BOT);

		const databaseServer = container.resolve<DatabaseServer>("DatabaseServer");
		this.databaseServer = databaseServer;
		const databaseImporter = container.resolve<ImporterUtil>("ImporterUtil");

		const saveServer = container.resolve<SaveServer>("SaveServer");

		const tables = databaseServer.getTables();
		// get the language files - english is default
		try {
			if (fs.existsSync(`${__dirname}/../lang/en.json`)) {
				const lg = require(`../lang/en.json`);
				this.lang = lg;
			}
		} catch (e) {
			console.error(e);
		}

		const lang = this.LocaleService.getDesiredGameLocale();
		try {
			if (lang && fs.existsSync(`${__dirname}/../lang/${lang}.json`)) {
				const lg = require(`../lang/${lang}.json`);
				this.lang = Object.assign(this.lang, lg);
			}
		} catch (e) {
			this.Logger.error("friendlyPMC: bad language file for " + lang + " - falling back to en");
			console.error(e);
		}

		this.Bots = Bots;

		this.botsTable = tables.bots;

		this.myDBFolder = `${this.preSptModLoader.getModPath(this.modFolderName)}database/`;
		this.mydb = loadRecursive(this.myDBFolder, ["squad"]);
		if ("squad" in this.mydb) delete this.mydb.squad;
		this.questItemEvent.ModDB(this.mydb, this.myDBFolder);

		const locations = tables.locations;
		for (let k in locations) {
			const loc: (typeof locations)["bigmap"] = locations[k];
			if (!loc.base || loc.base.Name == "Private Sector" || loc.base.Name == "Terminal" || loc.base.Name == "Town" || loc.base.Name == "Suburbs" || loc.base.Name == "Arena") continue;

			if (!loc.base.BotLocationModifier?.AdditionalHostilitySettings) continue;
			this._hostilitySettings[k] = objectCopy(loc.base.BotLocationModifier.AdditionalHostilitySettings);
		}

		// add new items to the database
		for (let item of this.mydb.pit_items.items) {
			tables.templates.items[item._id] = item;
			let handbook = this.mydb.pit_items.handbook.find((i: any) => i.Id == item._id);
			tables.templates.handbook.Items.push(handbook);
			if (this.mydb.pit_items.locales) {
				let lang = this.mydb.pit_items.locales.find((i: any) => i.Id == item._id);
				if (lang.Clone) {
					const locales = Object.values(tables.locales.global) as Record<string, string>[];
					for (const locale of locales) {
						locale[`${item._id} Name`] = locale[lang.Clone + " Name"];
						locale[`${item._id} ShortName`] = locale[lang.Clone + " ShortName"];
						locale[`${item._id} Description`] = locale[lang.Clone + " Description"];
					}
				}
			}
		}
		for (const preset in this.mydb.globals.ItemPresets) {
			tables.globals.ItemPresets[preset] = this.mydb.globals.ItemPresets[preset];
			const locales = Object.values(tables.locales.global) as Record<string, string>[];
			for (const locale of locales) {
				locale[preset] = "";
			}
		}

		// add new traders to the database
		this.knightTrader.AddToDb(tables);

		// add new chat bots to the database
		container.register<KnightChatBot>("KnightChatBot", KnightChatBot, {
			lifecycle: Lifecycle.Singleton,
		});
		container.register<BigPipeChatBot>("BigPipeChatBot", BigPipeChatBot, {
			lifecycle: Lifecycle.Singleton,
		});
		container.register<BirdEyeChatBot>("BirdEyeChatBot", BirdEyeChatBot, {
			lifecycle: Lifecycle.Singleton,
		});

		// add the squad manager to the database
		container.register<SquadChatBot>("SquadChatBot", SquadChatBot, {
			lifecycle: Lifecycle.Singleton,
		});
		this.squadBot = container.resolve<SquadChatBot>("SquadChatBot");
		this.squadBot.SetDatabaseLocation(this.myDBFolder);
		this.squadBot.SetLang(this.lang);
		this.squadBot.ModDB(this.mydb, this.myDBFolder);

		const knightBot = container.resolve<KnightChatBot>("KnightChatBot");
		knightBot.SetLang(this.lang);
		this.knightBot = knightBot;

		const bigPipeBot = container.resolve<BigPipeChatBot>("BigPipeChatBot");
		bigPipeBot.SetLang(this.lang);
		this.bigPipeBot = bigPipeBot;

		const birdEyeBot = container.resolve<BirdEyeChatBot>("BirdEyeChatBot");
		birdEyeBot.SetLang(this.lang);
		this.birdEyeBot = birdEyeBot;

		container.resolve<DialogueController>("DialogueController").registerChatBot(knightBot);
		container.resolve<DialogueController>("DialogueController").registerChatBot(this.squadBot);

		this.questItemEvent.setKnightChatBot(knightBot, this.knightTrader);
	}

	originalGenerateBot: BotGenerator["generateBot"];
	generateBot(sessionId: string, bot: IBotBase, botJsonTemplate: IBotType, botGenerationDetails: IBotGenerationDetails) {
		const role = botGenerationDetails.role.toLowerCase();
		// ensure goons have high chance of meds
		if (role == "followerbirdeye" || role == "followerbigpipe" || role == "bossknight") {
			botJsonTemplate.generation.items.healing.weights = {
				"0": 0,
				"1": 2,
				"2": 6,
			};
		}

		const result = this.originalGenerateBot(sessionId, bot, botJsonTemplate, botGenerationDetails);

		return result;
	}

	originalGetOtherProfile: ProfileController["getOtherProfile"];
	getOtherProfile(sessionId: string, request: IGetOtherProfileRequest) {
		if (request.accountId == this.knightBot.getChatBot().aid.toString()) return this.knightBot.PlayerVisualRepresentation(sessionId);
		else if (request.accountId == this.bigPipeBot.getChatBot().aid.toString()) return this.bigPipeBot.PlayerVisualRepresentation(sessionId);
		else if (request.accountId == this.birdEyeBot.getChatBot().aid.toString()) return this.birdEyeBot.PlayerVisualRepresentation(sessionId);

		const visualization = this.squadBot.getSquadProfileVisualization(sessionId, request.accountId) as IGetOtherProfileResponse;

		if (visualization) return visualization;

		return this.originalGetOtherProfile(sessionId, request);
	}

	originalDeleteFriend: DialogueCallbacks["deleteFriend"];
	deleteFriend(url: string, request: IDeleteFriendRequest, sessionID: string) {
		this.squadBot.deleteBot(sessionID, request.friend_id.toString());

		return this.originalDeleteFriend(url, request, sessionID);
	}

	originalAcceptFriendRequest: DialogueCallbacks["acceptFriendRequest"];
	acceptFriendRequest(url: string, request: IAcceptFriendRequestData, sessionID: string) {
		return this.httpResponseUtil.getBody(this.squadBot.confirmRecruitBot(sessionID, request.profileId));
	}

	originalDeclineFriendRequest: DialogueCallbacks["declineFriendRequest"];
	declineFriendRequest(url: string, request: IDeclineFriendRequestData, sessionID: string) {
		this.squadBot.declineRecruitBot(sessionID, request.profileId);
		return this.originalDeclineFriendRequest(url, request, sessionID);
	}

	originalListInbox: DialogueCallbacks["listInbox"];
	listInbox(url: string, info: IEmptyRequestData, sessionID: string) {
		const list = this.squadBot.recruitList(sessionID);
		if (list.length) return this.httpResponseUtil.getBody(list);
		return this.originalListInbox(url, info, sessionID);
	}

	originalRemovePlayerFromGroup: MatchCallbacks["removePlayerFromGroup"];
	removePlayerFromGroup(url: string, info: IMatchGroupPlayerRemoveRequest, sessionID: string) {
		let idx = this._raidGroups[sessionID].indexOf(info.aidToKick.toString());
		if (idx != -1) {
			this._raidGroups[sessionID].splice(idx, 1);
		}

		return this.originalRemovePlayerFromGroup(url, info, sessionID);
	}

	originalHandleItemEvent: QuestItemEventRouter["handleItemEvent"];
	handleItemEvent(eventAction: string, pmcData: IPmcData, body: any, sessionID: string) {
		this.questItemEvent.handleItemEvent(eventAction, pmcData, body, sessionID);
		return this.originalHandleItemEvent(eventAction, pmcData, body, sessionID);
	}

	originalGameStart: GameCallbacks["gameStart"];
	gameStart(url: string, info: IEmptyRequestData, sessionID: string) {
		this.squadBot.clearRaidSquad(sessionID);
		this.squadBot.clearAutoRaidSquad(sessionID);
		this._raidGroups[sessionID] = [];
		this._raidScavs[sessionID] = [];
		this._raidBoses[sessionID] = [];

		const result = this.originalGameStart(url, info, sessionID);
		const profile = this.profileHelper.getPmcProfile(sessionID);
		if (!profile || !profile.Quests) return result;

		profile.Quests.forEach(quest => {
			let id = quest.qid;
			if (Quests[id]) {
				if (quest.status == 2) {
					this.questItemEvent.handleItemEvent("QuestAccept", profile, { qid: id }, sessionID);
				}
			}
		});

		// patch for ABPS mod
		if (this.dependencyContainer.isRegistered("RaidInformation")) {
			const raidInfo = this.dependencyContainer.resolve<any>("RaidInformation");
			raidInfo.sessionId = sessionID;
			raidInfo.location = "bigmap";
		}

		return result;
	}
}

export const mod = new friendlyPMC();
