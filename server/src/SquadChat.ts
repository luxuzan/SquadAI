import { IDialogueChatBot } from "@spt/helpers/Dialogue/IDialogueChatBot";
import { NotificationSendHelper } from "@spt/helpers/NotificationSendHelper";
import { ISendMessageRequest } from "@spt/models/eft/dialog/ISendMessageRequest";
import { MemberCategory } from "@spt/models/enums/MemberCategory";
import { MailSendService } from "@spt/services/MailSendService";
import { inject, injectable } from "tsyringe";

import { NotificationEventType } from "@spt/models/enums/NotificationEventType";

import { IWsNotificationEvent } from "@spt/models/eft/ws/IWsNotificationEvent";
import { IGroupCharacter } from "@spt/models/eft/match/IGroupCharacter";

import { IUserDialogInfo } from "@spt/models/eft/profile/ISptProfile";
import { MessageType } from "@spt/models/enums/MessageType";
import { HashUtil } from "@spt/utils/HashUtil";
import { ProfileHelper } from "@spt/helpers/ProfileHelper";
import { RandomUtil } from "@spt/utils/RandomUtil";
import { BotGenerator } from "@spt/generators/BotGenerator";
import { BotController } from "@spt/controllers/BotController";

import { IGetOtherProfileResponse } from "@spt/models/eft/profile/IGetOtherProfileResponse";
import { ItemTpl } from "@spt/models/enums/ItemTpl";
import { BotLevelGenerator } from "@spt/generators/BotLevelGenerator";

import { GameEditions } from "@spt/models/enums/GameEditions";
import { ISendMessageDetails } from "@spt/models/spt/dialog/ISendMessageDetails";

@injectable()
export class SquadChatBot implements IDialogueChatBot {
	private _squadList: IUserDialogInfo[] = [];
	private _squadProfilesVisualizations: { [key: string]: IGetOtherProfileResponse[] } = {};

	//prettier-ignore
	public constructor(
        @inject("MailSendService") protected mailSendService: MailSendService, 
        @inject("ProfileHelper") protected profileHelper: ProfileHelper, 
        @inject("NotificationSendHelper") protected notificationSendHelper: NotificationSendHelper, 
        @inject("HashUtil") protected hashUtil: HashUtil,
        @inject("RandomUtil") protected randUtil: RandomUtil,
        @inject("BotGenerator") protected botGenerator: BotGenerator,
        @inject("BotLevelGenerator") protected botLevelGenerator: BotLevelGenerator,
        @inject("BotController") protected botController: BotController
    ) {
        
    }

	getChatBot(): IUserDialogInfo {
		return {
			_id: "67b0f29e151899410b04aacb",
			aid: 1113679,
			Info: {
				Level: 1,
				MemberCategory: MemberCategory.EMISSARY,
				SelectedMemberCategory: MemberCategory.EMISSARY,
				Nickname: "SquadManager",
				Side: "Usec",
			},
		};
	}

	getSquadList() {
		return this._squadList;
	}

	getSquadProfileVisualization(sessionID: string, aid: string) {
		return this._squadProfilesVisualizations[sessionID]?.find(profile => profile.aid.toString() === aid);
	}

	public handleMessage(sessionId: string, request: ISendMessageRequest): string {
		if (request.text == "/generate") {
			let nickname = request.text.split(" ")[1];
			this._GenerateMember(sessionId, nickname);
		}

		return request.dialogId;
	}

	private _GenerateMember(sessionId: string, nickname?: string) {
		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);

		const result = this.botGenerator.prepareAndGenerateBot(sessionId, {
			isPmc: true,
			side: pmcProfile.Info.Side,
			role: pmcProfile.Info.Side == "Usec" ? "pmcUSEC" : "pmcBEAR",
			playerLevel: pmcProfile.Info.Level,
			playerName: pmcProfile.Info.Nickname,
			botRelativeLevelDeltaMax: 5,
			botRelativeLevelDeltaMin: 5,
			botCountToGenerate: 1,
			botDifficulty: "hard",
			locationSpecificPmcLevelOverride: {
				min: Math.max(1, pmcProfile.Info.Level - 5),
				max: Math.min(100, pmcProfile.Info.Level + 5),
			},
			isPlayerScav: false,
			allPmcsHaveSameNameAsPlayer: false,
		});

		if (nickname) {
			result.Info.Nickname = nickname;
		}

		const info = {
			_id: result._id,
			aid: result.aid,
			Info: {
				Level: result.Info.Level,
				MemberCategory: MemberCategory.DEFAULT,
				SelectedMemberCategory: MemberCategory.DEFAULT,
				Nickname: result.Info.Nickname,
				Side: result.Info.Side,
			},
			GameVersion: GameEditions.EDGE_OF_DARKNESS,
		};

		this._squadList.push(info);
		this._squadProfilesVisualizations[sessionId] = this._squadProfilesVisualizations[sessionId] || [];
		this._squadProfilesVisualizations[sessionId].push({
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
		});

		setTimeout(() => {
			const profile = this.getChatBot();
			let messageText = "Added " + info.Info.Nickname + " to your squad. Check friends list for details.";
			const details: ISendMessageDetails = {
				recipientId: sessionId,
				sender: MessageType.USER_MESSAGE,
				senderDetails: profile,
				//@prettier-ignore
				messageText: messageText,
			};
			const senderDialog = this.mailSendService["getDialog"](details);

			senderDialog.Users = senderDialog.Users || [];
			senderDialog.Users.push(profile);
			senderDialog.new++;

			const message = this.mailSendService["createDialogMessage"](senderDialog._id, details);
			senderDialog.messages.push(message);

			// Send message off to player so they get it in client
			const notificationMessage = this.mailSendService["notifierHelper"].createNewMessageNotification(message);
			this.notificationSendHelper.sendMessage(details.recipientId, notificationMessage);

			setTimeout(() => {
				const notification = {
					type: NotificationEventType.FRIEND_LIST_REQUEST_ACCEPTED,
					eventId: this.hashUtil.generate(),
					Info: info.Info,
					_id: info._id,
					aid: info.aid,
					isLeader: false,
					isReady: true,
				};
				this.notificationSendHelper.sendMessage(sessionId, notification);
			}, 200);
		}, 1000);
	}
}
