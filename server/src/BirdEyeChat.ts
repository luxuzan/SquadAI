import { injectable } from "tsyringe";
import { IWsGroupMatchInviteAccept, KnightChatBot } from "./KnightChat";
import { NotificationEventType } from "@spt/models/enums/NotificationEventType";
import { MessageType } from "@spt/models/enums/MessageType";
import { ISendMessageDetails } from "@spt/models/spt/dialog/ISendMessageDetails";
import { IUserDialogInfo } from "@spt/models/eft/profile/IUserDialogInfo";
import { MemberCategory } from "@spt/models/enums/MemberCategory";

@injectable()
export class BirdEyeChatBot extends KnightChatBot {
	protected _botRole = "followerBirdEye";

	getChatBot(): IUserDialogInfo {
		return {
			_id: "677c4e0cc7a538c4210d4d49",
			aid: 1113581,
			Info: {
				Level: 60,
				MemberCategory: MemberCategory.SHERPA,
				SelectedMemberCategory: MemberCategory.SHERPA,
				Nickname: "BirdEye",
				Side: "Usec",
			},
		};
	}

	public SetLang(lang: { [key: string]: any }) {
		super.SetLang(lang);
		this.chatHelp.joinRaid = lang.chatHelp.joinRaid.BirdEye;
		this.chatResponses.joinRaid = lang.chatResponses.joinRaid.BirdEye;
		this.chatResponses.declineRaid = lang.chatResponses.declineRaid.BirdEye;
	}

	public acceptInvite(sessionId: string, currentGroup: string[]) {
		const profile = this.getChatBot();

		if (this._PlayerHasHostileQuests(sessionId)) {
			this._DenyInvite(sessionId, this.randUtil.getArrayValue(this.chatResponses.hostileRaid));
			return false;
		}

		if (currentGroup.length > 0 && currentGroup.some(player => !this.allowedGrouPlayers.includes(player))) {
			this._DenyInvite(sessionId);
			setTimeout(() => {
				this._SendUserMessage(sessionId, this.randUtil.getArrayValue(this.chatResponses.declineRaid));
			}, 500);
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
			this._SendUserMessage(sessionId, this.randUtil.getArrayValue(this.chatResponses.joinRaid));
		}, 1000);

		return true;
	}
}
