import { IDialogueChatBot } from "@spt/helpers/Dialogue/IDialogueChatBot";
import { NotificationSendHelper } from "@spt/helpers/NotificationSendHelper";
import { ISendMessageRequest } from "@spt/models/eft/dialog/ISendMessageRequest";
import { MemberCategory } from "@spt/models/enums/MemberCategory";
import { MailSendService } from "@spt/services/MailSendService";
import { inject, injectable } from "tsyringe";

import { NotificationEventType } from "@spt/models/enums/NotificationEventType";

import { IWsNotificationEvent } from "@spt/models/eft/ws/IWsNotificationEvent";
import { IGroupCharacter } from "@spt/models/eft/match/IGroupCharacter";

import { IUserDialogInfo } from "@spt/models/eft/profile/IUserDialogInfo";
import { MessageType } from "@spt/models/enums/MessageType";
import { HashUtil } from "@spt/utils/HashUtil";
import { ProfileHelper } from "@spt/helpers/ProfileHelper";
import { RandomUtil } from "@spt/utils/RandomUtil";
import { BotGenerator } from "@spt/generators/BotGenerator";
import { BotController } from "@spt/controllers/BotController";

import { IGetOtherProfileResponse } from "@spt/models/eft/profile/IGetOtherProfileResponse";
import { ItemTpl } from "@spt/models/enums/ItemTpl";
import { ISendMessageDetails } from "@spt/models/spt/dialog/ISendMessageDetails";

export interface IWsGroupMatchInviteAccept extends IWsNotificationEvent, IGroupCharacter {}

@injectable()
export class KnightChatBot implements IDialogueChatBot {
	protected _botRole = "bossKnight";
	protected _traderId = "67768b19fa281ca31708b187";

	protected _hostileQuests = ["649570491bb4d158bc4d0168", "6658a15615cbb1b2c6014d5b", "66e01ad6835f78499f049180", "626bdcc3a371ee3a7a3514c5", "647710905320c660d91c15a5", "6179ad0a6e9dd54ac275e3f2", "6613f307fca4f2f386029409", "6615141bfda04449120269a7"];

	private _StringFormat(str: string, ...values: string[]) {
		return str.replace(/\{(\d+)\}/g, function (match, number) {
			return typeof values[number] != "undefined" && values[number] !== null ? values[number] : match;
		});
	}
	//prettier-ignore
	public constructor(
        @inject("MailSendService") protected mailSendService: MailSendService, 
        @inject("ProfileHelper") protected profileHelper: ProfileHelper, 
        @inject("NotificationSendHelper") protected notificationSendHelper: NotificationSendHelper, 
        @inject("HashUtil") protected hashUtil: HashUtil,
        @inject("RandomUtil") protected randUtil: RandomUtil,
        @inject("BotGenerator") protected botGenerator: BotGenerator,
        @inject("BotController") protected botController: BotController
    ) {
        
    }

	public SetLang(lang: { [key: string]: any }) {
		this.chatHelp.joinRaid = lang.chatHelp.joinRaid.Knight;
		this.chatHelp.giveWeapon = this._StringFormat(lang.chatHelp.giveWeapon, "'" + this.chatCommands.giveWeapon.join("' or '") + "'");

		this.chatResponses.giveWeapon = lang.chatResponses.giveWeapon;
		this.chatResponses.joinRaid = lang.chatResponses.joinRaid.Knight;
		this.chatResponses.declineRaid = lang.chatResponses.declineRaid.Knight;
		this.chatResponses.hostileRaid = lang.chatResponses.hostileRaid.Knight;
		this.chatResponses.hostileQuests = lang.chatResponses.hostileQuests.Knight;
		this.chatResponses.help = lang.chatResponses.help;
	}

	"chatCommands" = {
		joinRaid: ["/join", "/teamup"],
		giveWeapon: ["/take", "/use "],
	};
	chatHelp = {
		joinRaid: "",
		giveWeapon: "",
	};
	chatResponses = {
		help: "",
		joinRaid: [""],
		hostileRaid: [""],
		declineRaid: [""],
		hostileQuests: [""],
		giveWeapon: "",
	};

	get allowedGrouPlayers() {
		return ["1113579", "1113580", "1113581"];
	}

	getChatBot(): IUserDialogInfo {
		return {
			_id: "677c4e0cc7a538c4210d4d47",
			aid: 1113579,
			Info: {
				Level: 60,
				MemberCategory: MemberCategory.SHERPA,
				SelectedMemberCategory: MemberCategory.SHERPA,
				Nickname: "Knight",
				Side: "Usec",
			},
		};
	}

	public PlayerVisualRepresentation(sessionId: string): IGetOtherProfileResponse {
		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);
		const raidSettings = this.botController["getMostRecentRaidSettings"]();
		const botGenerationDetails = this.botController["getBotGenerationDetailsForWave"](
			{
				Role: this._botRole,
				Limit: 1,
				Difficulty: "hard",
			},
			pmcProfile,
			false,
			raidSettings,
			1,
			false
		);
		const preparedBotBase = this.botGenerator["getPreparedBotBase"](
			botGenerationDetails.eventRole ?? botGenerationDetails.role, // Use eventRole if provided,
			pmcProfile.Info.Side,
			botGenerationDetails.botDifficulty
		);

		const botRole = botGenerationDetails.role;
		const botJsonTemplateClone = this.botController["cloner"].clone(this.botController["botHelper"].getBotTemplate(botRole));

		botGenerationDetails.botRelativeLevelDeltaMax = 50;
		botGenerationDetails.botRelativeLevelDeltaMin = 1;

		const result = this.botGenerator["generateBot"](sessionId, preparedBotBase, botJsonTemplateClone, botGenerationDetails);
		result.Info.Level = 60;
		result.Info.Experience = 9999999;

		const info = Object.assign(this.getChatBot(), { GameVersion: "edge_of_darkness" });

		return {
			id: info._id,
			aid: info.aid,
			info: {
				nickname: info.Info.Nickname,
				side: info.Info.Side,
				experience: result.Info.Experience,
				memberCategory: info.Info.MemberCategory,
				bannedState: pmcProfile.Info.BannedState,
				bannedUntil: pmcProfile.Info.BannedUntil,
				registrationDate: pmcProfile.Info.RegistrationDate,
			},
			customization: {
				head: result.Customization.Head,
				body: result.Customization.Body,
				feet: result.Customization.Feet,
				hands: result.Customization.Hands,
				dogtag: result.Customization.DogTag,
			},
			skills: pmcProfile.Skills,
			equipment: {
				// Default inventory tpl
				Id: result.Inventory.items.find(item => item._tpl === ItemTpl.INVENTORY_DEFAULT)._id,
				Items: result.Inventory.items,
			},
			achievements: pmcProfile.Achievements,
			favoriteItems: [],
			pmcStats: {
				eft: {
					totalInGameTime: pmcProfile.Stats.Eft.TotalInGameTime,
					overAllCounters: pmcProfile.Stats.Eft.OverallCounters,
				},
			},
			scavStats: {
				eft: {
					totalInGameTime: pmcProfile.Stats.Eft.TotalInGameTime,
					overAllCounters: pmcProfile.Stats.Eft.OverallCounters,
				},
			},
			hideout: pmcProfile.Hideout,
			customizationStash: pmcProfile.Inventory.hideoutCustomizationStashId,
			hideoutAreaStashes: pmcProfile.Inventory.hideoutAreaStashes,
			items: [],
		};
	}

	public handleMessage(sessionId: string, request: ISendMessageRequest): string {
		if (request.text == "/help") {
			setTimeout(() => {
				this.mailSendService.sendUserMessageToPlayer(sessionId, this.getChatBot(), this.chatResponses.help);
				setTimeout(() => {
					let message = this.chatHelp.joinRaid;
					//message += "\n\n" + this.chatHelp.giveWeapon;
					this.mailSendService.sendUserMessageToPlayer(sessionId, this.getChatBot(), message);
				}, 1000);
			}, 1000);
			return request.dialogId;
		}

		return request.dialogId;
	}

	protected _PlayerHasHostileQuests(sessionId: string): boolean {
		const profile = this.profileHelper.getPmcProfile(sessionId);

		return profile.Quests.some(quest => this._hostileQuests.includes(quest.qid) && [2, 3].includes(quest.status));
	}

	public isQuestHostile(questId: string): boolean {
		return this._hostileQuests.includes(questId);
	}

	public reactToQuestAccept(sessionId: string, questId: string) {
		if (!this.isQuestHostile(questId)) return;

		let message = this.randUtil.getArrayValue(this.chatResponses.hostileQuests);
		this.mailSendService.sendMessageToPlayer({
			recipientId: sessionId,
			sender: MessageType.NPC_TRADER,
			//@ts-ignore
			trader: this._traderId,
			messageText: message,
		});
	}

	public acceptInvite(sessionId: string, currentGroup: string[]) {
		const profile = this.getChatBot();

		if (this._PlayerHasHostileQuests(sessionId)) {
			this._DenyInvite(sessionId, this.randUtil.getArrayValue(this.chatResponses.hostileRaid));
			return false;
		}

		if (currentGroup.length > 0 && currentGroup.some(player => !this.allowedGrouPlayers.includes(player))) {
			this._DenyInvite(sessionId, this.randUtil.getArrayValue(this.chatResponses.declineRaid));
			return false;
		}

		const notification = {
			type: NotificationEventType.GROUP_MATCH_INVITE_ACCEPT,
			eventId: this.hashUtil.generate(),
			Info: profile.Info,
			_id: profile._id,
			aid: profile.aid,
			isLeader: false,
			isReady: true,
			PlayerVisualRepresentation: this.PlayerVisualRepresentation(sessionId),
		};
		this.notificationSendHelper.sendMessage(sessionId, notification);

		setTimeout(() => {
			let message = this.randUtil.getArrayValue(this.chatResponses.joinRaid);
			this.mailSendService.sendMessageToPlayer({
				recipientId: sessionId,
				sender: MessageType.NPC_TRADER,
				//@ts-ignore
				trader: this._traderId,
				messageText: message,
			});
		}, 1000);

		return true;
	}

	protected _DenyInvite(sessionId: string, msg?: string) {
		const profile = this.getChatBot();

		const notification = {
			type: NotificationEventType.GROUP_MATCH_INVITE_DECLINE,
			eventId: this.hashUtil.generate(),
			Info: {
				Nickname: profile.Info.Nickname,
				Side: profile.Info.Side,
				Level: profile.Info.Level,
				MemberCategory: profile.Info.MemberCategory,
				SelectedMemberCategory: profile.Info.MemberCategory,
				Ignored: false,
				Banned: false,
			},
			_id: profile._id,
			aid: profile.aid,
		};
		this.notificationSendHelper.sendMessage(sessionId, notification);

		if (msg)
			setTimeout(() => {
				let message = msg;
				this.mailSendService.sendMessageToPlayer({
					recipientId: sessionId,
					sender: MessageType.NPC_TRADER,
					//@ts-ignore
					trader: this._traderId,
					messageText: message,
				});
			}, 500);
	}

	protected _SendUserMessage(sessionId: string, messageText: string) {
		const profile = this.getChatBot();

		const details: ISendMessageDetails = {
			recipientId: sessionId,
			sender: MessageType.USER_MESSAGE,
			senderDetails: profile,
			//@prettier-ignore
			messageText: messageText,
		};
		// Get dialog, create if doesn't exist
		const senderDialog = this.mailSendService["getDialog"](details);

		senderDialog.Users = senderDialog.Users || [];
		senderDialog.Users.push(profile); // insertion is here

		// Flag dialog as containing a new message to player
		senderDialog.new++;

		// Craft message
		const message = this.mailSendService["createDialogMessage"](senderDialog._id, details);

		// Add message to dialog
		senderDialog.messages.push(message);

		// Send message off to player so they get it in client
		const notificationMessage = this.mailSendService["notifierHelper"].createNewMessageNotification(message);
		this.notificationSendHelper.sendMessage(details.recipientId, notificationMessage);
	}
}
