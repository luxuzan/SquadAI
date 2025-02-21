import { IDialogueChatBot } from "@spt/helpers/Dialogue/IDialogueChatBot";
import { NotificationSendHelper } from "@spt/helpers/NotificationSendHelper";
import { ISendMessageRequest } from "@spt/models/eft/dialog/ISendMessageRequest";
import { MemberCategory } from "@spt/models/enums/MemberCategory";
import { MailSendService } from "@spt/services/MailSendService";
import { inject, injectable } from "tsyringe";

import { NotificationEventType } from "@spt/models/enums/NotificationEventType";

import { IWsNotificationEvent } from "@spt/models/eft/ws/IWsNotificationEvent";
import { IGroupCharacter } from "@spt/models/eft/match/IGroupCharacter";

import { IUserDialogDetails, IUserDialogInfo } from "@spt/models/eft/profile/ISptProfile";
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

import { ILogger } from "@spt/models/spt/utils/ILogger";
import { Common, IBotBase } from "@spt/models/eft/common/tables/IBotBase";
import { objectCopy, objectForEach } from "./Utils";

import { promises as fs, lstatSync, readdirSync, readFileSync } from "fs";
import { IPmcData } from "@spt/models/eft/common/IPmcData";
import { PlayerService } from "@spt/services/PlayerService";
import { IConfig } from "@spt/models/eft/common/IGlobals";
import { DatabaseServer } from "@spt/servers/DatabaseServer";
import { LocaleService } from "@spt/services/LocaleService";

export interface IBotDialogInfo extends IUserDialogInfo {
	Info: IUserDialogDetails & {
		Tactic: string;
	};
}

@injectable()
export class SquadChatBot implements IDialogueChatBot {
	private _squadProfilesVisualizations: { [key: string]: IGetOtherProfileResponse[] } = {};
	private _squadProfiles: { [key: string]: IBotBase[] } = {};
	private _raidSquad: { [key: string]: string[] } = {};

	private _database: string;

	private _commands: {
		[key: string]: {
			description: string;
			handler: (sessionId: string, params?: string[]) => void;
			params?: string[];
			paramsrequired?: boolean;
		};
	} = {};

	private _chatResponses = {
		declineRaid: [""],
	};

	//prettier-ignore
	public constructor(
        @inject("WinstonLogger") protected logUtil: ILogger,
        @inject("MailSendService") protected mailSendService: MailSendService, 
        @inject("ProfileHelper") protected profileHelper: ProfileHelper, 
        @inject("NotificationSendHelper") protected notificationSendHelper: NotificationSendHelper, 
        @inject("HashUtil") protected hashUtil: HashUtil,
        @inject("RandomUtil") protected randUtil: RandomUtil,
        @inject("BotGenerator") protected botGenerator: BotGenerator,
        @inject("BotLevelGenerator") protected botLevelGenerator: BotLevelGenerator,
        @inject("BotController") protected botController: BotController,
        @inject("PlayerService") protected playerService: PlayerService,
        @inject("DatabaseServer") protected database: DatabaseServer,
        @inject("LocaleService") protected localeService: LocaleService
    ) {

        this._commands["add"] = {
            description:"Add a new squad member",
            handler:(sessionId:string,params?:string[])=>{
                let nickname = params && params[0] ? params[0] : null;
				this._GenerateMember(sessionId, nickname);
            },
            params:["nickname"],
            paramsrequired:false
        };

        this._commands["equip"] = {
            description:"Equip a squad member",
            handler:(sessionId:string, params:string[])=>{
				let nickname = params[0];
				let equipment = params[1];

				const profile = this._squadProfiles[sessionId].find(profile => profile.Info.Nickname == nickname);
				if (!profile) {
                    setTimeout(() => {
					    this._sendMessage(sessionId, "Member not found.");
                    },500);
					return;
				}

				if(this._EquipMember(sessionId, profile, equipment)) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, "Equipped " + nickname + " with " + equipment);
                    },500);

                    this._SaveProfile(sessionId, profile);
                }
            },
            params:["nickname", "equipment"],
            paramsrequired:true
        };

        this._commands["tactic"] = {
            description:"Set a tactic for a squad member",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                let tactic = (params[1] || "").toLowerCase();
                let availableTactics = ["default", "marksman", "support","pusher","holder"];

                if (!tactic || !availableTactics.includes(tactic)) {
                    this._sendMessage(sessionId, "Invalid tactic. Available tactics: " + availableTactics.join(", "));
                    return;
                }

                if(tactic == "support") {
                    tactic = "guard";
                }
                
                const bot = this._squadProfiles[sessionId].find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, "Member not found.");
                    },500);
                    return;
                }
                bot.Info["Tactic"] = tactic.toLowerCase();

                setTimeout(() => {
                    this._sendMessage(sessionId, "Tactic set for " + nickname + " to " + tactic);
                },500);

                this._SaveProfile(sessionId, bot);
            },
            params:["nickname", "tactic"],
            paramsrequired:true
        }

        this._commands["rename"] = {
            description:"Rename a squad member",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                let newname = params[1];

                const bot = this._squadProfiles[sessionId].find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, "Member not found.");
                    },500);
                    return;
                }

                bot.Info.Nickname = newname;

                setTimeout(() => {
                    this._sendMessage(sessionId, "Renamed " + nickname + " to " + newname);
                },500);

                this._SaveProfile(sessionId, bot);
            },
            params:["nickname", "newname"],
            paramsrequired:true
        }
        
    }

	public handleMessage(sessionId: string, request: ISendMessageRequest): string {
		try {
			if (request.text.startsWith("/")) {
				let command = request.text.split(" ")[0].substring(1);
				let params = request.text.split(" ").slice(1);
				if (this._commands[command]) {
					if (this._commands[command].paramsrequired && (!params || params.length < this._commands[command].params.length)) {
						this._sendMessage(sessionId, "Invalid command. Usage: /" + command + " <" + this._commands[command].params.join("> <") + ">");
						return request.dialogId;
					}
					this._commands[command].handler(sessionId, params);
				} else {
					this._sendMessage(sessionId, "Invalid command. Available commands: /" + Object.keys(this._commands).join(", /"));
				}
			}
		} catch (e) {
			this.logUtil.error(e);
			this._sendMessage(sessionId, "An error occurred while processing your command.");
		}

		return request.dialogId;
	}

	public SetLang(lang: { [key: string]: any }) {
		this._chatResponses.declineRaid = lang.chatResponses.declineRaid.Member;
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

	getSquadList(sessionID: string) {
		return (this._squadProfiles[sessionID] || []).map(profile => {
			return {
				_id: profile._id,
				aid: profile.aid,
				Info: {
					Level: profile.Info.Level,
					MemberCategory: profile.Info.MemberCategory,
					SelectedMemberCategory: profile.Info.SelectedMemberCategory,
					Nickname: profile.Info.Nickname,
					Side: profile.Info.Side,
				},
				GameVersion: profile.Info.GameVersion,
			};
		});
	}

	getSquadProfileVisualization(sessionID: string, aid: string) {
		let visualization = this._squadProfilesVisualizations[sessionID]?.find(profile => profile.aid.toString() == aid);

		if (!visualization) return null;

		let profile = this._squadProfiles[sessionID].find(profile => profile.aid.toString() == aid);
		if (!profile) return null;
		// always ensure the bot has up to date equipment
		if (profile.Info["Equipment"] != "Default") {
			if (!this._EquipMember(sessionID, profile, profile.Info["Equipment"])) {
				profile.Info["Equipment"] = "Default";
				this._SaveProfile(sessionID, profile);
			}
		}

		visualization.equipment.Id = profile.Inventory.items.find(item => item._tpl == ItemTpl.INVENTORY_DEFAULT)._id;
		visualization.equipment.Items = profile.Inventory.items;

		return visualization;
	}

	getRaidSquad(sessionID: string) {
		let squad = this._raidSquad[sessionID] || [];
		return this._squadProfiles[sessionID].filter(profile => {
			let good = false;
			for (let aid of squad) {
				if (aid == profile.aid.toString()) {
					good = true;
					break;
				}
			}
			return good;
		});
	}

	clearRaidSquad(sessionID: string) {
		this._raidSquad[sessionID] = [];
	}

	getBotsDetails(sessionID: string) {
		const tables = this.database.getTables();
		return (this._squadProfiles[sessionID] || []).map(profile => {
			let tc = profile.Info["Tactic"].toLowerCase();

			let voiceId;
			objectForEach(tables.templates.customization, (template, id) => {
				if (template._name == profile.Info.Voice) {
					voiceId = id;
					return false;
				}
			});
			return {
				aid: profile.aid.toString(),
				tactic: tc.charAt(0).toUpperCase() + tc.slice(1),
				equipment: profile.Info["Equipment"],
				head: profile.Customization.Head,
				voice: voiceId,
			};
		});
	}

	getBotCusomizationOptions() {
		const tables = this.database.getTables();
		const locales = this.localeService.getLocaleDb();

		const heads: { id: string; name: string }[] = [];
		const voices: { id: string; name: string }[] = [];

		tables.globals.config.Customization.CustomizationVoice.forEach(voice => {
			objectForEach(tables.templates.customization, (template, id) => {
				if ((template._name == voice.voice && locales[id + " Name"]) || locales[id]) {
					voices.push({ id: id, name: locales[id + " Name"] || locales[id] });
					return false;
				}
			});
		});

		objectForEach(tables.globals.config.Customization.SavageHead, head => {
			objectForEach(tables.templates.customization, (template, id) => {
				if ((id == head.head && locales[id + " Name"]) || locales[id]) {
					heads.push({ id: id, name: locales[id + " Name"] || locales[id] });
					return false;
				}
			});
		});

		return { heads: heads, voices: voices };
	}

	setBotTactic(sessionID: string, aid: string, tactic: string) {
		const bot = this._squadProfiles[sessionID].find(bot => bot.aid.toString() == aid);
		if (!bot) return;
		bot.Info["Tactic"] = tactic.toLowerCase();
		this._SaveProfile(sessionID, bot);
	}

	setBotSuit(sessionID: string, aid: string, suit: string[]) {
		const profile = (this._squadProfiles[sessionID] || []).find(profile => profile.aid.toString() == aid);
		if (!profile) return;
		profile.Customization.Body = suit[0];
		profile.Customization.Feet = suit[1];

		this._SaveProfile(sessionID, profile);

		const visualization = (this._squadProfilesVisualizations[sessionID] || []).find(profile => profile.aid.toString() == aid);
		if (!visualization) return;

		visualization.customization.body = suit[0];
		visualization.customization.feet = suit[1];
	}

	setBotEquipment(sessionId: string, aid: string, equipment: string) {
		const profile = this._squadProfiles[sessionId].find(profile => profile.aid.toString() == aid);
		if (!profile) {
			return;
		}
		if (this._EquipMember(sessionId, profile, equipment)) {
			this._SaveProfile(sessionId, profile);
		}
	}

	setBotChars(sessionID: string, aid: string, id: string, type: string) {
		const bot = this._squadProfiles[sessionID].find(bot => bot.aid.toString() == aid);
		if (!bot) return;
		if (type == "Head") bot.Customization.Head = id;
		else if (type == "Voice") {
			objectForEach(this.database.getTables().templates.customization, (template, i) => {
				if (i == id) {
					bot.Info.Voice = template._name;
					return false;
				}
			});
		}

		this._SaveProfile(sessionID, bot);

		if (type == "Head") {
			const visualization = (this._squadProfilesVisualizations[sessionID] || []).find(profile => profile.aid.toString() == aid);
			if (!visualization) return;

			visualization.customization.head = id;
		}
	}

	updateBotProfile(
		sessionId: string,
		aid: string,
		changes: {
			Experience?: number;
			Skills?: {
				Id: string;
				Current: number;
				Progress: number;
				PointsEarnedDuringSession: number;
			}[];
		}
	) {
		const bot = this._squadProfiles[sessionId].find(bot => bot.aid.toString() == aid);
		if (!bot) return;

		if (changes.Experience) bot.Info.Experience += changes.Experience;
		if (changes.Skills) {
			changes.Skills.forEach(skill => {
				let currentSkill = bot.Skills.Common.find(s => s.Id == skill.Id);
				if (currentSkill) {
					currentSkill.Progress = Math.round(skill.Current + skill.Progress);
				} else {
					bot.Skills.Common.push({
						Id: skill.Id,
						Progress: Math.round(skill.Current + skill.Progress),
						PointsEarnedDuringSession: 0,
						LastAccess: 0,
					});
				}
			});
		}

		this.playerService.calculateLevel(bot);

		const visualization = (this._squadProfilesVisualizations[sessionId] || []).find(profile => profile.aid.toString() == aid);
		if (!visualization) return;

		visualization.info.experience = bot.Info.Experience;
		visualization.skills = bot.Skills;

		this._SaveProfile(sessionId, bot);
	}

	deleteBot(sessionId: string, pid: string) {
		const profile = this._squadProfiles[sessionId].find(profile => profile._id == pid);
		if (!profile) return;

		const aid = profile.aid.toString();

		const index = this._squadProfiles[sessionId].indexOf(profile);
		this._squadProfiles[sessionId].splice(index, 1);
		this._squadProfilesVisualizations[sessionId].splice(index, 1);

		const raidSquad = this._raidSquad[sessionId] || [];

		if (raidSquad.includes(aid)) {
			raidSquad.splice(raidSquad.indexOf(aid), 1);
		}

		fs.unlink(this._database + `squad/${sessionId}/${aid}.json`).catch(e => {
			this.logUtil.error(e);
		});
	}

	private _sendMessage(sessionId: string, msg: string, bot?: IUserDialogInfo) {
		const profile = bot || this.getChatBot();
		let messageText = msg;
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
	}

	public acceptInvite(sessionId: string, aid: string, currentGroup: string[] = [], bossPlayers: string[] = []) {
		const profile = (this._squadProfiles[sessionId] || []).find(profile => profile.aid.toString() == aid);
		console.log("currentGroup: ", currentGroup);
		console.log("bossPlayers: ", bossPlayers);
		if (profile) {
			// check if player has the Goons already in their group
			if (currentGroup.length > 0 && currentGroup.some(player => bossPlayers.includes(player))) {
				const notification = {
					type: NotificationEventType.GROUP_MATCH_INVITE_DECLINE,
					eventId: this.hashUtil.generate(),
					Info: {
						Nickname: profile.Info.Nickname,
						Side: profile.Info.Side,
						Level: profile.Info.Level,
						MemberCategory: profile.Info.MemberCategory,
						SelectedMemberCategory: profile.Info.MemberCategory,
					},
					_id: profile._id,
					aid: profile.aid,
					isLeader: false,
					isReady: true,
				};
				this.notificationSendHelper.sendMessage(sessionId, notification);
				setTimeout(() => {
					this._sendMessage(sessionId, this.randUtil.getArrayValue(this._chatResponses.declineRaid), profile);
				}, 500);
				return false;
			}
			// send the invite accept notification
			const notification = {
				type: NotificationEventType.GROUP_MATCH_INVITE_ACCEPT,
				eventId: this.hashUtil.generate(),
				Info: {
					Nickname: profile.Info.Nickname,
					Side: profile.Info.Side,
					Level: profile.Info.Level,
					MemberCategory: profile.Info.MemberCategory,
					SelectedMemberCategory: profile.Info.MemberCategory,
				},
				_id: profile._id,
				aid: profile.aid,
				isLeader: false,
				isReady: true,
			};
			this.notificationSendHelper.sendMessage(sessionId, notification);
			// mark the member as part of the raid squad
			this._raidSquad[sessionId] = this._raidSquad[sessionId] || [];
			this._raidSquad[sessionId].push(profile.aid.toString());

			return true;
		}
		return false;
	}

	private _GenerateMember(sessionId: string, nickname?: string) {
		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);

		if (nickname) {
			const existingProfile = this._squadProfilesVisualizations[sessionId]?.find(profile => profile.info.nickname == nickname);
			if (existingProfile) {
				setTimeout(() => {
					this._sendMessage(sessionId, "Member already exists in squad.");
				}, 500);
				return;
			}
		}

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

		const info = this._AddProfile(sessionId, result, pmcProfile);

		const notification = {
			type: NotificationEventType.FRIEND_LIST_REQUEST_ACCEPTED,
			eventId: this.hashUtil.generate(),
			_id: info._id,
			aid: info.aid,
			profile: {
				_id: info._id,
				aid: info.aid,
				Info: {
					Nickname: info.Info.Nickname,
					Side: info.Info.Side,
					Level: info.Info.Level,
					MemberCategory: info.Info.MemberCategory,
					SelectedMemberCategory: info.Info.MemberCategory,
					Ignored: false,
					Banned: false,
				},
			},
		};
		this.notificationSendHelper.sendMessage(sessionId, notification);

		setTimeout(() => {
			let messageText = "Added " + info.Info.Nickname + " to your squad. Check friends list for details.";
			this._sendMessage(sessionId, messageText);
		}, 1000);

		this._SaveProfile(sessionId, result);
	}

	private _EquipMember(sessionID: string, bot: IBotBase, equipid: string) {
		//const pmcProfile = this.profileHelper.getPmcProfile(sessionID);
		const playerProfile = this.profileHelper.getFullProfile(sessionID);

		const equipment = playerProfile.userbuilds.equipmentBuilds?.find(e => e.Name == equipid);
		if (!equipment) return false;

		let eid = equipment.Items[0]._id;
		let clonedBuild = objectCopy(equipment.Items);
		let newid = this.hashUtil.generate();
		clonedBuild[0]._id = newid;
		clonedBuild.forEach(item => {
			if (item.parentId == eid) {
				item.parentId = newid;
			}
		});

		// go through all the items and ensure their ids are unique in the clonedBuild, exclude the first item
		// check the parent id of any item to update it to the new id should the item have a parent an item for which we just changed the id
		clonedBuild.forEach(item => {
			if (item._id == newid) return;
			const _pid = item._id;
			item._id = this.hashUtil.generate();
			clonedBuild.forEach(i => {
				if (i.parentId == _pid) i.parentId = item._id;
			});
		});

		bot.Inventory.equipment = newid;
		// remember bot's tag and secured container so we can add them back later
		const botSpecialItems = bot.Inventory.items.filter(item => {
			if (!item.slotId) return false;
			const id = item.slotId.toLowerCase();
			return id.toLowerCase().includes("dogtag") || id.includes("secured") || item.slotId.includes("special");
		});
		// switch out the equipment and put back the special items
		bot.Inventory.items = clonedBuild
			.filter(item => {
				if (!item.slotId) return true;
				return !item.slotId.includes("SpecialSlot") && !item.slotId.includes("SecuredContainer");
			})
			.concat(
				botSpecialItems.map(item => {
					if (item.slotId.includes("SpecialSlot")) {
						let id = clonedBuild.find(i => i.slotId == "Pockets")?._id;
						if (!id) item.parentId = newid;
						else item.parentId = id;
					} else item.parentId = newid;

					return item;
				})
			);

		bot.Info["Equipment"] = equipid;

		return true;
	}

	private _AddProfile(sessionId: string, profile: IBotBase, pmcProfile?: IPmcData) {
		this._squadProfiles[sessionId] = this._squadProfiles[sessionId] || [];
		this._squadProfiles[sessionId].push(profile);

		profile.Info["Tactic"] = profile.Info["Tactic"] || "default";
		profile.Info["Equipment"] = profile.Info["Equipment"] || "Default";

		const info = {
			_id: profile._id,
			aid: profile.aid,
			Info: {
				Level: profile.Info.Level,
				MemberCategory: MemberCategory.GROUP,
				SelectedMemberCategory: MemberCategory.GROUP,
				Nickname: profile.Info.Nickname,
				Side: profile.Info.Side,
			},
			GameVersion: GameEditions.EDGE_OF_DARKNESS,
		};

		profile.Info = Object.assign(profile.Info, info.Info);
		profile.Info.BannedState = pmcProfile ? pmcProfile.Info.BannedState : profile.Info.BannedState;
		profile.Info.BannedUntil = pmcProfile ? pmcProfile.Info.BannedUntil : profile.Info.BannedUntil;
		profile.Info.RegistrationDate = pmcProfile ? pmcProfile.Info.RegistrationDate : profile.Info.RegistrationDate;
		profile.Achievements = pmcProfile ? pmcProfile.Achievements : profile.Achievements;
		profile.Stats.Eft = profile.Stats.Eft || ({} as any);
		profile.Stats.Eft.TotalInGameTime = pmcProfile ? pmcProfile.Stats.Eft.TotalInGameTime : profile.Stats.Eft.TotalInGameTime || 0;
		profile.Stats.Eft.OverallCounters = pmcProfile ? pmcProfile.Stats.Eft.OverallCounters : profile.Stats.Eft.OverallCounters;

		//profile.Skills = pmcProfile ? pmcProfile.Skills : profile.Skills;

		this._squadProfilesVisualizations[sessionId] = this._squadProfilesVisualizations[sessionId] || [];
		this._squadProfilesVisualizations[sessionId].push({
			id: info._id,
			aid: info.aid,
			info: {
				nickname: info.Info.Nickname,
				side: info.Info.Side,
				experience: profile.Info.Experience,
				memberCategory: info.Info.MemberCategory,
				bannedState: profile.Info.BannedState,
				bannedUntil: profile.Info.BannedUntil,
				registrationDate: profile.Info.RegistrationDate,
			},
			customization: {
				head: profile.Customization.Head,
				body: profile.Customization.Body,
				feet: profile.Customization.Feet,
				hands: profile.Customization.Hands,
			},
			skills: profile.Skills,
			equipment: {
				// Default inventory tpl
				Id: profile.Inventory.items.find(item => item._tpl == ItemTpl.INVENTORY_DEFAULT)._id,
				Items: profile.Inventory.items,
			},
			achievements: profile.Achievements,
			favoriteItems: [],
			pmcStats: {
				eft: {
					totalInGameTime: profile.Stats.Eft.TotalInGameTime,
					overAllCounters: profile.Stats.Eft.OverallCounters,
				},
			},
			scavStats: {
				eft: {
					totalInGameTime: profile.Stats.Eft.TotalInGameTime,
					overAllCounters: profile.Stats.Eft.OverallCounters,
				},
			},
		});

		return info;
	}

	private _SaveProfile(sessionId: string, profile: IBotBase) {
		fs.access(this._database + `squad/${sessionId}`)
			.catch(() => {
				return fs.mkdir(this._database + `squad/${sessionId}`, { recursive: true });
			})
			.then(() => {
				return fs.writeFile(this._database + `squad/${sessionId}/${profile.aid}.json`, JSON.stringify(profile, null, 4));
			})
			.catch(e => {
				this.logUtil.error(e);
			});
	}

	public SetDatabaseLocation(database: string) {
		this._database = database;

		const squadDir = `${this._database}/squad/`;

		fs.access(squadDir)
			.catch(() => {
				return fs.mkdir(squadDir, { recursive: true });
			})
			.then(() => {
				return fs.readdir(squadDir).then(files => {
					files.forEach(sessionId => {
						const sessionDir = `${squadDir}/${sessionId}`;
						if (lstatSync(sessionDir).isDirectory()) {
							readdirSync(sessionDir).forEach(file => {
								const filePath = `${sessionDir}/${file}`;
								const profile = JSON.parse(readFileSync(filePath, "utf-8"));
								this._AddProfile(sessionId, profile);
							});
						}
					});
				});
			});
	}
}
