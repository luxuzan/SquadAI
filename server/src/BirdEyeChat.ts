import { injectable } from "tsyringe";
import { IWsGroupMatchInviteAccept, KnightChatBot } from "./KnightChat";
import { NotificationEventType } from "@spt/models/enums/NotificationEventType";
import { MessageType } from "@spt/models/enums/MessageType";
import { ISendMessageDetails } from "@spt/models/spt/dialog/ISendMessageDetails";
import { IUserDialogInfo } from "@spt/models/eft/profile/ISptProfile";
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
	}

	public acceptInvite(sessionId: string) {
		const profile = this.getChatBot();

		if (this._PlayerHasHostileQuests(sessionId)) {
			this._DenyInvite(sessionId);
			return;
		}

		const notification: IWsGroupMatchInviteAccept = {
			type: NotificationEventType.GROUP_MATCH_INVITE_ACCEPT,
			eventId: this.hashUtil.generate(),
			Info: profile.Info,
			_id: profile._id,
			aid: profile.aid,
			isLeader: false,
			isReady: true,
		};
		this.notificationSendHelper.sendMessage(sessionId, notification);

		setTimeout(() => {
			let messageText = this.randUtil.getArrayValue(this.chatResponses.joinRaid);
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
			this.mailSendService["notificationSendHelper"].sendMessage(details.recipientId, notificationMessage);
		}, 1000);
	}
}
