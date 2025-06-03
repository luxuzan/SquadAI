import { IDialogueChatBot } from "@spt/helpers/Dialogue/IDialogueChatBot";
import { NotificationSendHelper } from "@spt/helpers/NotificationSendHelper";
import { ISendMessageRequest } from "@spt/models/eft/dialog/ISendMessageRequest";
import { MemberCategory } from "@spt/models/enums/MemberCategory";
import { MailSendService } from "@spt/services/MailSendService";
import { inject, injectable } from "tsyringe";

import { NotificationEventType } from "@spt/models/enums/NotificationEventType";

import { IEquipmentBuild } from "@spt/models/eft/profile/ISptProfile";
import { IUserDialogDetails, IUserDialogInfo } from "@spt/models/eft/profile/IUserDialogInfo";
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
import { Common, IBotBase, IInventory } from "@spt/models/eft/common/tables/IBotBase";
import { objectCopy, objectForEach } from "./Utils";

import { promises as fs, lstatSync, readdirSync, readFileSync } from "fs";
import { IPmcData } from "@spt/models/eft/common/IPmcData";
import { PlayerService } from "@spt/services/PlayerService";
import { IConfig } from "@spt/models/eft/common/IGlobals";
import { DatabaseServer } from "@spt/servers/DatabaseServer";
import { LocaleService } from "@spt/services/LocaleService";
import { BotGenerationCacheService } from "@spt/services/BotGenerationCacheService";
import { SptWebSocketConnectionHandler } from "@spt/servers/ws/SptWebSocketConnectionHandler";
import { EquipmentBuildType } from "@spt/models/enums/EquipmentBuildType";
import { IItem } from "@spt/models/eft/common/tables/IItem";
import { BotHelper } from "@spt/helpers/BotHelper";
import { BotInventoryGenerator } from "@spt/generators/BotInventoryGenerator";
import { LogTextColor } from "@spt/models/spt/logging/LogTextColor";
import { EquipmentSlots } from "@spt/models/enums/EquipmentSlots";
import { ApplicationContext } from "@spt/context/ApplicationContext";
import { ContextVariableType } from "@spt/context/ContextVariableType";

export interface IBotDialogInfo extends IUserDialogInfo {
	Info: IUserDialogDetails & {
		Tactic: string;
	};
}

@injectable()
export class SquadChatBot implements IDialogueChatBot {
	private _squadProfiles: { [key: string]: (IBotBase & { Info: { Equipment?: string; Tactic?: string; EquipmentFreeze?: boolean } })[] } = {};
	private _defaultEquipment: { [key: string]: IItem[] } = {};
	private _raidSquad: { [key: string]: string[] } = {};
	private _pendingRaidInvite: string[] = [];
	private _autoRaidSquad: { [key: string]: string[] } = {};

	private _squadRequestsCandidates: { [key: string]: IBotBase[] } = {};
	private _squadRequestList: { [key: string]: IBotBase[] } = {};

	private _database: string;

	private _mydb: { [key: string]: any } = {};
	private _mydbplace = "";

	private _commands: {
		[key: string]: {
			description: string;
			handler: (sessionId: string, params?: string[]) => void;
			params?: string[];
			paramsvalues?: { [key: string]: string[] };
			paramsrequired?: boolean;
		};
	} = {};

	private _chatResponses = {
		declineRaid: [""],
	};

	private _defaultRaidSettings = {
		keyId: "",
		onlinePveRaidStates: {
			Woods: false,
			bigmap: false,
			develop: false,
			factory4_day: false,
			factory4_night: false,
			hideout: false,
			Interchange: false,
			laboratory: false,
			Lighthouse: false,
			"Private Area": false,
			RezervBase: false,
			Sandbox: false,
			Sandbox_high: false,
			Shoreline: false,
			Suburbs: false,
			TarkovStreets: false,
			Terminal: false,
			Town: false,
		},
		location: "Woods",
		transitionType: 1,
		timeVariant: "CURR",
		metabolismDisabled: false,
		timeAndWeatherSettings: {
			isRandomTime: false,
			isRandomWeather: false,
			cloudinessType: "Clear",
			rainType: "NoRain",
			windType: "Light",
			fogType: "NoFog",
			timeFlowType: "x1",
			hourOfDay: -1,
		},
		botSettings: {
			isScavWars: false,
			botAmount: "AsOnline",
		},
		wavesSettings: {
			botAmount: "AsOnline",
			botDifficulty: "AsOnline",
			isBosses: true,
			isTaggedAndCursed: false,
		},
		side: "Pmc",
		raidMode: "Online",
		playersSpawnPlace: "SamePlace",
		CanShowGroupPreview: true,
	};

	private _tacticsLocalization: string[];
	private _equipOptionsLang: string[];
	private _commandsLang: { [key: string]: any } = {};

	private _StringFormat(str: string, ...values: string[]) {
		return str.replace(/\{(\d+)\}/g, function (match, number) {
			return typeof values[number] != "undefined" && values[number] !== null ? values[number] : match;
		});
	}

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
        @inject("BotGenerationCacheService") protected botGenerationCacheService: BotGenerationCacheService,
        @inject("BotInventoryGenerator") protected botInventoryGenerator: BotInventoryGenerator,
        @inject("BotHelper") protected botHelper: BotHelper,
        @inject("BotController") protected botController: BotController,
        @inject("PlayerService") protected playerService: PlayerService,
        @inject("DatabaseServer") protected database: DatabaseServer,
        @inject("LocaleService") protected localeService: LocaleService,
        @inject("SptWebSocketConnectionHandler") protected webSocketHandler: SptWebSocketConnectionHandler,
        @inject("ApplicationContext") protected applicationContext: ApplicationContext,
    ) {

        this._commands["add"] = {
            description:"Add a new squad member",
            handler: async (sessionId:string,params?:string[])=>{
                let nickname = params && params[0] ? params[0] : null;

                if(this.hasRestrictions(sessionId)) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.add.error02, nickname));
                    },500);
                    return;
                }

                try {
				    await this._generateMember(sessionId, nickname);
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.add.success, nickname));
                    },500);
                } catch (e) {
                    console.log(e);
                    this.logUtil.error(e.message);
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.add.error03, e.message));
                    },500);
                }
            },
            params:["nickname"],
            paramsrequired:false
        };

        this._commands["rename"] = {
            description:"Rename a squad member",
            handler:async (sessionId:string, params:string[])=>{
                let nickname = params[0];
                let newname = params[1];

                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                bot.Info.Nickname = newname;
                try {
                    await this._SaveProfile(sessionId, bot);
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.rename.success, nickname, newname));
                    },500);
                    // update user's messages with the new nickname
                    const player = this.profileHelper.getFullProfile(sessionId);
                    if(player.dialogues)Object.keys(player.dialogues).forEach(dialogId => {
                        const dialog = player.dialogues[dialogId];
                        if(dialog.Users) {
                            dialog.Users.forEach(user => {
                                if(user.aid == bot.aid) {
                                    user.Info.Nickname = newname;
                                }
                            });
                        }
                    });
                } catch (e) {
                    setTimeout(() => {
                        this._sendMessage(sessionId,  e.message);
                    },500);
                }
            },
            params:["nickname", "newname"],
            paramsrequired:true
        };

        this._commands["delete"] = {
            description:"Delete a squad member",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                this.deleteBot(sessionId, bot._id);

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.delete.success, nickname));
                },500);
            },
            params:["nickname"],
            paramsrequired:true
        }

        this._commands["autojoin"] = {
            handler: (sessionId:string, params:string[])=>{
                let nickname = params[0];
                let availableStates = this._commands["autojoin"].paramsvalues["state"];

                let state = (params[1] || "").toLowerCase();
                
                if (!state || !availableStates.includes(state)) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[0], availableStates.join(", ")));
                    return;
                }

                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                const baid = bot.aid.toString();
                this._autoRaidSquad[sessionId] = this._autoRaidSquad[sessionId] || [];

                if (state == "off") {
                    if(this._pendingRaidInvite.includes(baid)) this._pendingRaidInvite.splice(this._pendingRaidInvite.indexOf(baid), 1);
                    if(this._autoRaidSquad[sessionId].includes(baid)) this._autoRaidSquad[sessionId].splice(this._autoRaidSquad[sessionId].indexOf(baid), 1);
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.autojoin.success,"OFF", nickname));
                    },500);
                    return;
                }

                

                if(state == "on") {
                    if(this._pendingRaidInvite.includes(baid)) this._pendingRaidInvite.splice(this._pendingRaidInvite.indexOf(baid), 1);
                    if(!this._autoRaidSquad[sessionId].includes(baid)) this._pendingRaidInvite.push(baid);
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.autojoin.success,"ON", nickname));
                    },500);
                }
                
            },
            description: "Toggle auto-join of a member to the raid group",
            params: ["nickname","state"],
            paramsvalues : {
                "state":["on", "off"]
            },
            paramsrequired: true,
        }

        this._commands["recruit"] = {
            description:"Toggle in raid recruitment for a squad member",
            handler : (sessionId:string, params:string[])=>{
                let state = params[0].toLowerCase();
                let availableStates = this._commands["recruit"].paramsvalues["state"];

                if (!state || !availableStates.includes(state)) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[0], availableStates.join(", ")));
                    return;
                }

                this._toggleRecruitment(sessionId, state == "on");

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.recruit.success,state == "on" ? "ON" : "OFF"));
                },500);
            },
            params:["state"],
            paramsvalues : {
                "state":["on", "off"]
            },
            paramsrequired:true
        };

        this._commands["pickups"] = {
            description:"Set how many pickups can be made during a raid",
            handler:(sessionId:string, params:string[])=>{
                let amount = parseInt(params[0]);
                if(isNaN(amount) || amount < 0 || amount > 10) {
                    this._sendMessage(sessionId, this._commandsLang.pickups.error);
                    return;
                }

                this._setPickups(sessionId, amount);

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.pickups.success, amount.toString()));
                },500);
            },
            params:["amount"],
            paramsrequired:true
        };

        this._commands["staticdefault"] = {
            description : "Save bot's current equipment as being the default one instead of generating new one each raid",
            handler : async (sessionId:string, params:string[])=>{
                let nickname = params[0];
                let state = params[1].toLowerCase();
                let availableStates = this._commands["staticdefault"].paramsvalues["state"];

                if (!state || !availableStates.includes(state)) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[1], availableStates.join(", ")));
                    return;
                }

                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                if(bot.Info["Equipment"] != "Default") {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.staticdefault.error, nickname, this._equipOptionsLang[0]));
                    },500);
                } else {
                    try {
                        bot.Info.EquipmentFreeze = state == "on";
                        await this._SaveProfile(sessionId, bot);
                        if(state == "on") {
                            this._StoreBotEquipment(sessionId, bot);
                        } else {
                            delete this._defaultEquipment[bot._id];
                            this._DeleteBotEquipment(sessionId, bot);
                        }
                        setTimeout(() => {
                            let message = this._StringFormat(this._commandsLang.staticdefault.success_on, nickname);
                            if(state == "off") {
                                message = this._StringFormat(this._commandsLang.staticdefault.success_off, nickname);
                            }
                            this._sendMessage(sessionId, message);
                        },500);
                    } catch (e) {
                        setTimeout(() => {
                            this._sendMessage(sessionId,  e.message);
                        },500);
                    }
                }
            },
            params : ["nickname","state"],
            paramsvalues : {
                "state":["on","off"]
            },
            paramsrequired:true
        };

        this._commands["equip"] = {
            description:"Equip a squad member with a specific equipment build",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                let equipid = params[1];
                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                if(!this._equipMember(sessionId, bot, equipid))
                {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.equip.error01);
                    },500);
                    return;
                } else if (this.hasRestrictions(sessionId)) {
					const eq = this._getEquipmentBuilds(sessionId, bot.aid.toString());
					if (!eq.find(e => e.name == equipid)) {
                        setTimeout(() => {
                            this._sendMessage(sessionId,this._StringFormat(this._commandsLang.equip.error02,nickname,equipid));
                        },500);
                        return;;
					}
				}

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.equip.success,nickname,equipid));
                },500);
            },
            params:["nickname", "equipid"],
            paramsrequired:true 
        };

        this._commands["tactic"] = {
            description:"Set a squad member's tactic",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                let tactic = params[1];
                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                const availableTactics = ["Default", "Guard", "Marksman", "Pusher", "Holder"];
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                if (!tactic || !availableTactics.includes(tactic)) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[1], availableTactics.join(", ")));
                    },500);
                    return;
                }

                this.setBotTactic(sessionId, bot.aid.toString(), tactic);

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.tactic.success,nickname,tactic));
                },500);
            },
            params:["nickname", "tactic"],
            paramsrequired:true
        };

        this._commands["info"] = {
            description:"Get information about a squad member",
            handler:(sessionId:string, params:string[])=>{
                let nickname = params[0];
                const bot = (this._squadProfiles[sessionId] || []).find(bot => bot.Info.Nickname == nickname);
                if (!bot) {
                    setTimeout(() => {
                        this._sendMessage(sessionId, this._commandsLang.help.invalidMember);
                    },500);
                    return;
                }

                const skills = bot.Skills.Common;
                
                let message = "Nickname: " + bot.Info.Nickname + "\n";
                message += "Level: " + bot.Info.Level + "\n";
                let tactic = bot.Info.Tactic;

                switch (tactic) {
                    case "default":
                        tactic = this._tacticsLocalization[0];
                        break;
                    case "guard":
                        tactic = this._tacticsLocalization[1];
                        break;
                    case "marksman":
                        tactic = this._tacticsLocalization[2];
                        break;
                    case "pusher":
                        tactic = this._tacticsLocalization[3];
                        break;
                    case "holder":
                        tactic = this._tacticsLocalization[4];
                        break;
                }

                message += "Tactic: " + tactic + "\n";
                message += "Experience: " + bot.Info.Experience + "\n\n";
                message += "Top Skills: \n";

                const firstSkills = ["Health","StressResistance","HeavyVests","LightVests","AimDrills","RecoilControl","Throwing"];
                const rankSkills = [ "Assault","DMR","SMG","LMG","Sniper","Pistol","Shotgun","Launcher","Revolver","HMG"];

                const locales = this.localeService.getLocaleDb();

                for (let skill of firstSkills) {
                    let currentSkill = skills.find(s => s.Id == skill);
                    if (currentSkill) {
                        message += locales[skill] + ": " + currentSkill.Progress + "\n";
                    }
                }

                message += "\nWeapon Skills: \n";
                // sort the skills by progress when it comes to rank skills
                let sortedSkills = skills.filter(s => rankSkills.includes(s.Id)).sort((a,b) => b.Progress - a.Progress);
                for (let skill of sortedSkills) {
                    message += locales[skill.Id] + ": " + skill.Progress + "\n";
                }
                setTimeout(() => {
                    this._sendMessage(sessionId, message);
                },500);
            },
            params:["nickname"],
            paramsrequired:true
        };

        this._commands["restrictions"] = {
            description:"Toggle restrictions for squad members",
            handler:(sessionId:string, params:string[])=>{
                let state = params[0].toLowerCase();
                let availableStates = this._commands["restrictions"].paramsvalues["state"];

                if (!state || !availableStates.includes(state)) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[0], availableStates.join(", ")));
                    return;
                }

                this._toggleRestrictions(sessionId, state == "on");

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.restrictions.success, state == "on" ? "ON" : "OFF"));
                },500);
            },
            params:["state"],
            paramsvalues : {
                "state":["on", "off"]
            },
            paramsrequired:true
        }

        this._commands["scavsquad"] = {
            description : "Spawn companions during scav raids",
            handler : (sessionId:string, params:string[])=>{
                let state = params[0].toLowerCase();
                let availableStates = this._commands["scavsquad"].paramsvalues["state"];

                if (!state || !availableStates.includes(state)) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, params[0], availableStates.join(", ")));
                    return;
                }

                this._toggleScavSquad(sessionId, state == "on");

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.scavsquad.success, state == "on" ? "ON" : "OFF"));
                },500);
            },
            params:["state"],
            paramsvalues : {
                "state":["on", "off"]
            },
            paramsrequired:true
        }

        this._commands["scavsquadsize"] = {
            description : "Set the size of the scav squad",
            handler : (sessionId:string, params:string[])=>{
                let size = parseInt(params[0]);
                if(isNaN(size) || size < 1) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.scavsquadsize.error_min, "1"));
                    return;
                }

                if(size > 10) {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.scavsquadsize.error_max, "10"));
                    return;
                }

                this._setMaxScavSquad(sessionId, size);

                setTimeout(() => {
                    this._sendMessage(sessionId, this._StringFormat(this._commandsLang.scavsquadsize.success, size.toString()));
                },500);
            },
            params:["size"],
            paramsrequired:true
        };
    }

	public handleMessage(sessionId: string, request: ISendMessageRequest): string {
		try {
			if (request.text.startsWith("/")) {
				let command = request.text.split(" ")[0].substring(1);

				if (command == "help") {
					setTimeout(() => {
						let message = this._commandsLang.help.title + ": ";
						this._sendMessage(sessionId, message);
						let i = 0;
						let ln = Object.keys(this._commands).length;
						const looper = () => {
							let cmd = Object.keys(this._commands)[i];
							let message = "/" + cmd + " - ";
							message += this._commands[cmd].description + "\n";
							message += `${this._commandsLang.help.use}: /` + cmd + (this._commands[cmd].params ? " " + this._commands[cmd].params.join(" ") + "" : "") + "\n\n";
							i++;
							this._sendMessage(sessionId, message);
							if (i < ln) setTimeout(looper, 500);
						};
						setTimeout(() => {
							looper();
						}, 1000);
					}, 500);

					return;
				}

				let params = [];
				const regex = /"([^"]+)"|\S+/g;
				let match;

				while ((match = regex.exec(request.text)) !== null) {
					if (match[1]) {
						// Quoted string without quotes
						params.push(match[1]);
					} else {
						// Unquoted word
						params.push(match[0]);
					}
				}
				params = params.slice(1);

				if (this._commands[command]) {
					if (this._commands[command].paramsrequired && (!params || params.length < this._commands[command].params.length)) {
						this._sendMessage(sessionId, `${this._commandsLang.help.invalidParams}: /` + command + " " + this._commands[command].params.join(" ") + "");
						return request.dialogId;
					}

					if (this._commands[command].paramsvalues) {
						for (let i = 0; i < this._commands[command].params.length; i++) {
							const param = this._commands[command].params[i];
							if (this._commands[command].paramsvalues[param] && !this._commands[command].paramsvalues[param].includes(params[i])) {
								this._sendMessage(sessionId, this._StringFormat(this._commandsLang.help.invalidValue, this._commands[command].params[i], this._commands[command].paramsvalues[this._commands[command].params[i]].join(", ")));
								return request.dialogId;
							}
						}
					}

					this._commands[command].handler(sessionId, params);
				} else {
					this._sendMessage(sessionId, `${this._commandsLang.help.invalidCommand}: /` + Object.keys(this._commands).join(", /"));
				}
			}
		} catch (e) {
			this.logUtil.error(e.message);
			this._sendMessage(sessionId, "An error occurred while processing your command.");
		}

		return request.dialogId;
	}

	public SetLang(lang: { [key: string]: any }) {
		this._chatResponses.declineRaid = lang.chatResponses.declineRaid.Member;
		this._tacticsLocalization = lang.tacticOptions;
		this._equipOptionsLang = lang.equipOptions;
		this._commandsLang = lang.squadManager;

		objectForEach(this._commands, (cmd, key) => {
			if (key != "info") this._commands[key].description = this._commandsLang[key].description;
		});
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

	getDeliveryBot(): IUserDialogInfo {
		return {
			_id: "67d3a28a3d6f4f7dbd09ed13",
			aid: 1113680,
			Info: {
				Level: 1,
				MemberCategory: MemberCategory.EMISSARY,
				SelectedMemberCategory: MemberCategory.EMISSARY,
				Nickname: "SquadDelivery",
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
		const profile = (this._squadProfiles[sessionID] || []).find(profile => profile.aid.toString() == aid);

		if (!profile) {
			let recruitProfile = this._squadRequestList[sessionID]?.find(profile => profile.aid.toString() == aid);
			if (recruitProfile) return this._GenerateVisualizations(recruitProfile);

			return null;
		} else {
			// always ensure the bot has up to date equipment
			if (profile.Info["Equipment"] != "Default") {
				if (!this._equipMember(sessionID, profile, profile.Info["Equipment"])) {
					profile.Info["Equipment"] = "Default";
					this._SaveProfile(sessionID, profile).catch(e => this.logUtil.error(e.message));
					// - check if the player has the equipment items in his stash, in case of restrictions
				} else if (this.hasRestrictions(sessionID)) {
					const eq = this._getEquipmentBuilds(sessionID, profile.aid.toString());
					if (!eq.find(e => e.name == profile.Info["Equipment"])) {
						profile.Info["Equipment"] = "Default";

						if (profile.Info.EquipmentFreeze && this._defaultEquipment[profile._id]) {
							profile.Inventory.items = this._defaultEquipment[profile._id];
							profile.Inventory.equipment = profile.Inventory.items[0]._id;
						} else {
							this.setDefaultEquipment(profile, sessionID);
						}

						this._SaveProfile(sessionID, profile).catch(e => this.logUtil.error(e.message));
					}
				}
			}
			return this._GenerateVisualizations(profile);
		}
	}

	getRaidSquad(sessionID: string) {
		let squad = this._raidSquad[sessionID] || [];
		return (this._squadProfiles[sessionID] || []).filter(profile => {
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

	clearAutoRaidSquad(sessionID: string) {
		this._autoRaidSquad[sessionID] = [];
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

	private _getMainEquipment(inventory: IInventory) {
		const mainSlots = [EquipmentSlots.FIRST_PRIMARY_WEAPON, EquipmentSlots.SECOND_PRIMARY_WEAPON, EquipmentSlots.HOLSTER, EquipmentSlots.ARMOR_VEST, EquipmentSlots.TACTICAL_VEST, EquipmentSlots.HEADWEAR, EquipmentSlots.FACE_COVER, EquipmentSlots.EYEWEAR, EquipmentSlots.EARPIECE, EquipmentSlots.BACKPACK];
		const plateSlots = ["Front_plate", "Back_plate", "Left_side_plate", "Right_side_plate"];
		const eqid = inventory.equipment;

		const items: IItem[] = [];

		const armorItems: IItem[] = [];
		const plateItems: IItem[] = [];

		function RecursiveChildrenGather(item: IItem) {
			const children = inventory.items.filter(child => child.parentId == item._id);
			children.forEach(child => {
				if (!["patron_in_weapon", "cartridges"].includes(child.slotId)) {
					items.push(child);
					RecursiveChildrenGather(child);
				}
			});
		}

		inventory.items.forEach(item => {
			if (item.parentId == eqid && mainSlots.includes(item.slotId as any)) {
				if ([EquipmentSlots.ARMOR_VEST, EquipmentSlots.TACTICAL_VEST].includes(item.slotId as any)) {
					armorItems.push(item);
				} else if (item.slotId != EquipmentSlots.BACKPACK) {
					RecursiveChildrenGather(item);
				}
				items.push(item);
			}

			if (item.parentId == eqid && plateSlots.includes(item.slotId)) {
				plateItems.push(item);
			}
		});

		plateItems.forEach(plate => {
			if (armorItems.find(armor => armor._id == plate.parentId)) {
				items.push(plate);
			}
		});

		return items;
	}
	/**
	 * Check that player does have the equipment items in his stash and not equipped
	 */
	private _hasEquipmentItems(sessionID: string, equipment: IEquipmentBuild, filterItems?: IItem[]) {
		const playerProfile = this.profileHelper.getFullProfile(sessionID);
		const playerEquipment = this._getMainEquipment(playerProfile.characters.pmc.Inventory);

		const equipmentItems = this._getMainEquipment(<IInventory>{ equipment: equipment.Root, items: equipment.Items });
		const equipmentTplCount: Record<string, number> = {};
		equipmentItems.forEach(eit => {
			equipmentTplCount[eit._tpl] = (equipmentTplCount[eit._tpl] || 0) + 1;
		});

		const foundItems: IItem[] = [];
		const foundTplCount: Record<string, number> = {};

		playerProfile.characters.pmc.Inventory.items.forEach(item => {
			if (
				equipmentTplCount[item._tpl] && // - check if the item is needed in the build
				(foundTplCount[item._tpl] || 0) < equipmentTplCount[item._tpl] && // - limit matches to required count
				!playerEquipment.includes(item) // - exclude equipped items
			) {
				if (filterItems && filterItems.includes(item)) return;
				foundItems.push(item);
				foundTplCount[item._tpl] = (foundTplCount[item._tpl] || 0) + 1; // - track found count
			}
		});

		return { has: equipmentItems.length == foundItems.length, items: foundItems };
	}

	private _toggleRestrictions(sessionID: string, state: boolean) {
		this._mydb.settings = this._mydb.settings || {};
		this._mydb.settings[sessionID] = this._mydb.settings[sessionID] || {};

		this._mydb.settings[sessionID].restrictions = state;

		if (!this._mydb.settings[sessionID].recruitment) {
			this._mydb.settings[sessionID].recruitment = state;
		}

		if (!this._mydb.settings[sessionID].pickups) {
			this._mydb.settings[sessionID].pickups = 1;
		}

		if (this._mydb.settings) fs.writeFile(this._mydbplace + "settings.json", JSON.stringify(this._mydb.settings, null, 4)).catch(e => this.logUtil.error(e.message));
	}

	public hasRestrictions(sessionID: string) {
		return this._mydb?.settings && this._mydb.settings[sessionID] && this._mydb.settings[sessionID].restrictions;
	}

	private _getEquipmentBuilds(sessionID: string, aid: string) {
		const playerProfile = this.profileHelper.getFullProfile(sessionID);
		const equipment: { id: string; name: string }[] = [];

		playerProfile.userbuilds.equipmentBuilds.forEach(equip => {
			if (equip.BuildType != EquipmentBuildType.CUSTOM) return;
			if (!this.hasRestrictions(sessionID)) {
				equipment.push({ id: equip.Id, name: equip.Name });
				return;
			}

			let equiped_by_another = false;

			const followers = this._squadProfiles[sessionID] || [];
			const usedItems: IItem[] = [];
			// prevent same equipment items being used by multiple bots
			for (let follower of followers) {
				if (follower.aid.toString() == aid) continue;
				if (follower.Info["Equipment"] != "Default") {
					for (let build of playerProfile.userbuilds.equipmentBuilds) {
						if (build.Name == follower.Info["Equipment"]) {
							let result = this._hasEquipmentItems(sessionID, build);
							if (result.items.length) {
								usedItems.push(...result.items);
							}
							break;
						}
					}
					break;
				}
			}

			// equipment is already in use by another bot
			if (equiped_by_another) return;
			// check that player does have the equipment items in his stash and not equipped
			if (!this._hasEquipmentItems(sessionID, equip, usedItems).has) return;

			equipment.push({ id: equip.Id, name: equip.Name });
		});

		return equipment;
	}

	getBotCustomizationOptions(sessionID: string, aid: string) {
		const tables = this.database.getTables();
		const locales = this.localeService.getLocaleDb();

		const heads: { id: string; name: string }[] = [];
		const voices: { id: string; name: string; voice: string }[] = [];
		const equipment: { id: string; name: string }[] = [
			{
				name: this._equipOptionsLang[0],
				id: this.hashUtil.generate(),
			},
		];

		const tactics: { id: string; name: string; tactic: string }[] = [
			{
				id: this.hashUtil.generate(),
				tactic: "Default",
				name: this._tacticsLocalization[0],
			},
			{
				id: this.hashUtil.generate(),
				tactic: "Guard",
				name: this._tacticsLocalization[1],
			},
			{
				id: this.hashUtil.generate(),
				tactic: "Marksman",
				name: this._tacticsLocalization[2],
			},
			{
				id: this.hashUtil.generate(),
				tactic: "Push",
				name: this._tacticsLocalization[3],
			},
			{
				id: this.hashUtil.generate(),
				tactic: "Defend",
				name: this._tacticsLocalization[4],
			},
		];

		tables.globals.config.Customization.CustomizationVoice.forEach(voice => {
			objectForEach(tables.templates.customization, (template, id) => {
				if ((template._name == voice.voice && locales[id + " Name"]) || locales[id]) {
					voices.push({ id: id, name: locales[id + " Name"] || locales[id], voice: template._name });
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

		equipment.push(...this._getEquipmentBuilds(sessionID, aid));

		return { heads, voices, equipment, tactics };
	}

	setBotTactic(sessionID: string, aid: string, tactic: string) {
		const bot = (this._squadProfiles[sessionID] || []).find(bot => bot.aid.toString() == aid);
		if (!bot) return;
		bot.Info["Tactic"] = tactic.toLowerCase();
		this._SaveProfile(sessionID, bot).catch(e => this.logUtil.error(e.message));
	}

	setBotSuit(sessionID: string, aid: string, suit: string[]) {
		const profile = (this._squadProfiles[sessionID] || []).find(profile => profile.aid.toString() == aid);
		if (!profile) return;
		profile.Customization.Body = suit[0];
		profile.Customization.Feet = suit[1];

		this._SaveProfile(sessionID, profile).catch(e => this.logUtil.error(e.message));
	}

	setBotEquipment(sessionId: string, aid: string, equipment: string) {
		const profile = (this._squadProfiles[sessionId] || []).find(profile => profile.aid.toString() == aid);
		if (!profile) {
			return;
		}
		if (this._equipMember(sessionId, profile, equipment)) {
			this._SaveProfile(sessionId, profile).catch(e => this.logUtil.error(e.message));
		}
	}

	setBotChars(sessionID: string, aid: string, id: string, type: string) {
		const bot = (this._squadProfiles[sessionID] || []).find(bot => bot.aid.toString() == aid);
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

		this._SaveProfile(sessionID, bot).catch(e => this.logUtil.error(e.message));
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
		if (!this._squadProfiles[sessionId]) return;
		const bot = this._squadProfiles[sessionId].find(bot => bot.aid.toString() == aid);
		if (!bot) return;

		if (changes.Experience) bot.Info.Experience += changes.Experience;

		this.playerService.calculateLevel(bot);

		if (changes.Skills) {
			changes.Skills.forEach(skill => {
				let currentSkill = bot.Skills.Common.find(s => s.Id == skill.Id);
				let progress = Math.round((skill.Current + skill.Progress) * 100) / 100;
				if (currentSkill) {
					currentSkill.Progress = progress;
				} else {
					bot.Skills.Common.push({
						Id: skill.Id,
						Progress: progress,
						PointsEarnedDuringSession: 0,
						LastAccess: 0,
					});
				}
			});
		}

		this._SaveProfile(sessionId, bot).catch(e => this.logUtil.error(e.message));
	}

	deleteBot(sessionId: string, pid: string) {
		if (!this._squadProfiles[sessionId]) return;
		const profile = this._squadProfiles[sessionId].find(profile => profile._id == pid);
		if (!profile) return;

		const aid = profile.aid.toString();

		const index = this._squadProfiles[sessionId].indexOf(profile);
		this._squadProfiles[sessionId].splice(index, 1);

		const raidSquad = this._raidSquad[sessionId] || [];

		if (raidSquad.includes(aid)) {
			raidSquad.splice(raidSquad.indexOf(aid), 1);
		}

		if (this._pendingRaidInvite.includes(aid)) {
			this._pendingRaidInvite.splice(this._pendingRaidInvite.indexOf(aid), 1);
		}

		if (this._autoRaidSquad[sessionId] && this._autoRaidSquad[sessionId].includes(aid)) {
			this._autoRaidSquad[sessionId].splice(this._autoRaidSquad[sessionId].indexOf(aid), 1);
		}

		fs.unlink(this._database + `squad/${sessionId}/${profile.aid}.json`).catch(e => {
			this.logUtil.error(e.message);
		});
		if (this._defaultEquipment[profile._id]) {
			delete this._defaultEquipment[profile._id];
		}

		fs.access(this._database + `squad/${sessionId}/${profile.aid}-equipment.json`)
			.then(() => {
				return fs.unlink(this._database + `squad/${sessionId}/${profile.aid}-equipment.json`).catch(e => {
					this.logUtil.error(e.message);
				});
			})
			.catch(e => null);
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
				Info: profile.Info,
				_id: profile._id,
				aid: profile.aid,
				isLeader: false,
				isReady: true,
				PlayerVisualRepresentation: this._GenerateVisualizations(profile),
			};
			this.notificationSendHelper.sendMessage(sessionId, notification);
			// mark the member as part of the raid squad
			this._raidSquad[sessionId] = this._raidSquad[sessionId] || [];
			this._raidSquad[sessionId].push(profile.aid.toString());
			// if this follower was set to auto accept invites, mark them as such
			if (this._pendingRaidInvite.includes(profile.aid.toString())) {
				this._pendingRaidInvite.splice(this._pendingRaidInvite.indexOf(profile.aid.toString()), 1);
				this._autoRaidSquad[sessionId] = this._autoRaidSquad[sessionId] || [];
				this._autoRaidSquad[sessionId].push(profile.aid.toString());
			}
			return true;
		}
		return false;
	}

	public getAutoInviteSquad(sessionId: string) {
		const squad = this._autoRaidSquad[sessionId] || [];

		return squad
			.map(id => {
				const profile = this._squadProfiles[sessionId].find(profile => profile.aid.toString() == id);
				if (profile) {
					return id;
				}
				return null;
			})
			.filter(id => id != null);
	}

	public getPendingAutoInviteSquad() {
		return this._pendingRaidInvite;
	}

	private async _generateMember(sessionId: string, nickname?: string) {
		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);

		if (nickname && this._squadProfiles[sessionId]) {
			const existingProfile = this._squadProfiles[sessionId].find(profile => profile.Info.Nickname.toLowerCase() == nickname.toLowerCase());
			if (existingProfile) {
				setTimeout(() => {
					this._sendMessage(sessionId, this._StringFormat(this._commandsLang.add.error01, nickname));
				}, 500);
				return;
			}
		}

		const raidCfg = this.applicationContext.getLatestValue(ContextVariableType.RAID_CONFIGURATION);

		if (!raidCfg) {
			this.applicationContext.addValue(ContextVariableType.RAID_CONFIGURATION, this._defaultRaidSettings);
		}

		const result = await this.botGenerator.prepareAndGenerateBot(sessionId, {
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

		return this._SaveProfile(sessionId, result);
	}

	public setDefaultEquipment(bot: IBotBase, sessionId: string) {
		const botJsonTemplateClone = objectCopy(this.botHelper.getBotTemplate(bot.Info.Settings.Role));

		bot.Inventory = this.botInventoryGenerator.generateInventory(sessionId, botJsonTemplateClone, bot.Info.Settings.Role.toLowerCase(), true, bot.Info.Level, bot.Info.GameVersion);

		const dogTagIdx = bot.Inventory.items.findIndex(item => item.slotId == "Dogtag");
		if (dogTagIdx > -1) {
			bot.Inventory.items.splice(dogTagIdx, 1);
		}

		this.botGenerator["addDogtagToBot"](bot);
		this.botGenerator["generateInventoryId"](bot);

		return bot;
	}

	private _equipMember(sessionID: string, bot: SquadChatBot["_squadProfiles"]["session"][0], equipid: string) {
		if (equipid == this._equipOptionsLang[0]) {
			bot.Info["Equipment"] = "Default";
			if (bot.Info.EquipmentFreeze && this._defaultEquipment[bot._id]) {
				bot.Inventory.items = this._defaultEquipment[bot._id];
				bot.Inventory.equipment = bot.Inventory.items[0]._id;
			} else {
				this.setDefaultEquipment(bot, sessionID);
			}
			return true;
		}

		const playerProfile = this.profileHelper.getFullProfile(sessionID);

		const equipment = playerProfile.userbuilds.equipmentBuilds?.find(e => e.Name == equipid);

		if (!equipment) {
			if (bot.Info.EquipmentFreeze && this._defaultEquipment[bot._id]) {
				bot.Inventory.items = this._defaultEquipment[bot._id];
				bot.Inventory.equipment = bot.Inventory.items[0]._id;
			}
			return false;
		}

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

		return info;
	}

	private _GenerateVisualizations(profile: IBotBase, sessionID?: string): IGetOtherProfileResponse {
		let pmcProfile: IPmcData = this.profileHelper.getPmcProfile(sessionID);

		return {
			id: profile._id,
			aid: profile.aid,
			info: {
				nickname: profile.Info.Nickname,
				side: profile.Info.Side,
				experience: profile.Info.Experience,
				memberCategory: MemberCategory.GROUP,
				bannedState: profile.Info.BannedState,
				bannedUntil: profile.Info.BannedUntil,
				registrationDate: pmcProfile ? pmcProfile.Info.RegistrationDate : profile.Info.RegistrationDate,
			},
			customization: {
				head: profile.Customization.Head,
				body: profile.Customization.Body,
				feet: profile.Customization.Feet,
				hands: profile.Customization.Hands,
				dogtag: profile.Inventory.items.find(item => item.slotId == "Dogtag")?._id,
			},
			skills: profile.Skills,
			equipment: {
				// Default inventory tpl
				Id: profile.Inventory.items.find(item => item._tpl == ItemTpl.INVENTORY_DEFAULT)._id,
				Items: profile.Inventory.items,
			},
			achievements: pmcProfile ? pmcProfile.Achievements : profile.Achievements,
			favoriteItems: [],
			pmcStats: {
				eft: {
					totalInGameTime: pmcProfile ? pmcProfile.Stats.Eft.TotalInGameTime : profile.Stats.Eft.TotalInGameTime,
					overAllCounters: pmcProfile ? pmcProfile.Stats.Eft.OverallCounters : profile.Stats.Eft.OverallCounters,
				},
			},
			scavStats: {
				eft: {
					totalInGameTime: pmcProfile ? pmcProfile.Stats.Eft.TotalInGameTime : profile.Stats.Eft.TotalInGameTime,
					overAllCounters: pmcProfile ? pmcProfile.Stats.Eft.OverallCounters : profile.Stats.Eft.OverallCounters,
				},
			},
			hideout: profile.Hideout,
			customizationStash: profile.Inventory.hideoutCustomizationStashId,
			hideoutAreaStashes: profile.Inventory.hideoutAreaStashes,
			items: [],
		};
	}

	private _SaveProfile(sessionId: string, profile: IBotBase) {
		return fs
			.access(this._database + `squad/${sessionId}`)
			.catch(() => {
				return fs.mkdir(this._database + `squad/${sessionId}`, { recursive: true });
			})
			.then(() => {
				return fs.writeFile(this._database + `squad/${sessionId}/${profile.aid}.json`, JSON.stringify(profile, null, 4));
			});
	}

	private _StoreBotEquipment(sessionId: string, profile: IBotBase) {
		fs.access(this._database + `squad/${sessionId}`)
			.catch(() => {
				return fs.mkdir(this._database + `squad/${sessionId}/`, { recursive: true });
			})
			.then(() => {
				let items = profile.Inventory.items;
				this._defaultEquipment[profile._id] = items;
				return fs.writeFile(this._database + `squad/${sessionId}/${profile.aid}-equipment.json`, JSON.stringify(items, null, 4));
			});
	}
	private _DeleteBotEquipment(sessionId: string, profile: IBotBase) {
		fs.unlink(this._database + `squad/${sessionId}/${profile.aid}-equipment.json`).catch(e => {
			this.logUtil.error(e.message);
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
							const equipments: { [key: string]: IItem[] } = {};
							const files = readdirSync(sessionDir);
							files.forEach(file => {
								const filePath = `${sessionDir}/${file}`;

								if (!file.includes("-equipment.json")) {
									const profile: SquadChatBot["_squadProfiles"]["session"][0] = JSON.parse(readFileSync(filePath, "utf-8"));
									this._AddProfile(sessionId, profile);

									if (profile.Info["Equipment"] == "Default" && equipments[profile.aid]) {
										profile.Inventory.items = equipments[profile.aid];
										profile.Inventory.equipment = equipments[profile.aid][0]._id;
									}
								}
							});

							files.forEach(file => {
								const filePath = `${sessionDir}/${file}`;
								if (file.includes("-equipment.json")) {
									try {
										const equipment = JSON.parse(readFileSync(filePath, "utf-8"));
										const aid = file.split("-")[0];
										const profile = (this._squadProfiles[sessionId] || []).find(profile => profile.aid.toString() == aid);
										if (profile) {
											if (profile.Info.Equipment == "Default") {
												profile.Inventory.items = equipment;
												profile.Inventory.equipment = equipment[0]._id;
											}
											this._defaultEquipment[profile._id] = equipment;
										} else {
											equipments[aid] = equipment;
										}
									} catch (e) {
										this.logUtil.error(e.message);
									}
								}
							});
						}
					});
				});
			});
	}

	public ModDB(db: { [key: string]: any }, path: string) {
		this._mydb = db;
		this._mydbplace = path;
	}

	private _toggleRecruitment(sessionID: string, state: boolean) {
		this._mydb.settings = this._mydb.settings || {};
		this._mydb.settings[sessionID] = this._mydb.settings[sessionID] || {};

		this._mydb.settings[sessionID].recruitment = state;

		if (!this._mydb.settings[sessionID].pickups) {
			this._mydb.settings[sessionID].pickups = 1;
		}

		if (this._mydb.settings) fs.writeFile(this._mydbplace + "settings.json", JSON.stringify(this._mydb.settings, null, 4)).catch(e => this.logUtil.error(e.message));
	}

	public canRecruit(sessionID: string) {
		return this._mydb?.settings && this._mydb.settings[sessionID] && this._mydb.settings[sessionID].recruitment;
	}

	public recruitNotice(sessionId: string) {
		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);

		const requests = this._squadRequestsCandidates[sessionId] || [];

		const botPicked = requests[this.randUtil.getInt(0, requests.length - 1)];
		this._squadRequestsCandidates[sessionId] = [];

		if (botPicked) {
			botPicked.Info.RegistrationDate = pmcProfile.Info.RegistrationDate;
			botPicked.Info.MemberCategory = MemberCategory.GROUP;
			botPicked.Info.SelectedMemberCategory = MemberCategory.GROUP;
			botPicked.Achievements = pmcProfile.Achievements;
			botPicked.Stats.Eft.TotalInGameTime = pmcProfile.Stats.Eft.TotalInGameTime;
			botPicked.Stats.Eft.OverallCounters = pmcProfile.Stats.Eft.OverallCounters;

			this._squadRequestList[sessionId] = this._squadRequestList[sessionId] || [];
			this._squadRequestList[sessionId].push(botPicked);

			return;
		}
	}

	public recruitList(sessionId: string) {
		const requests = this._squadRequestList[sessionId] || [];

		const pmcProfile = this.profileHelper.getPmcProfile(sessionId);

		const response = requests.map(profile => {
			return {
				_id: this.hashUtil.generate(),
				from: profile._id,
				to: pmcProfile._id,
				date: Math.round(Date.now() / 1000),
				profile: {
					_id: profile._id,
					aid: profile.aid,
					Info: {
						Nickname: profile.Info.Nickname,
						Side: profile.Info.Side,
						Level: profile.Info.Level,
						MemberCategory: MemberCategory.GROUP,
						SelectedMemberCategory: MemberCategory.GROUP,
						Ignored: false,
						Banned: false,
					},
				},
			};
		});
		return response;
	}

	public recruitBot(sessionID: string, id: string, botprofile?: IBotBase) {
		if (!this.canRecruit(sessionID)) {
			return;
		}

		const bot = botprofile ? botprofile : this.botGenerationCacheService.getUsedBot(id);

		if (!bot) {
			this.logUtil.info("Bot not found in cache");
			return;
		}

		const pmcProfile = this.profileHelper.getPmcProfile(sessionID);

		let playerLevel = pmcProfile.Info.Level;
		let botLevel = bot.Info.Level;

		let recruitChance = 100;

		let levelDifference = botLevel - playerLevel;

		if (levelDifference >= 10) {
			recruitChance = 0;
		} else if (levelDifference <= -10) {
			recruitChance = 100;
		} else {
			recruitChance = (1 - (levelDifference + 10) / 20) * 100;
			recruitChance = Math.round(recruitChance);
		}

		if (this.randUtil.getInt(0, 100) <= recruitChance) {
			bot.Info.RegistrationDate = pmcProfile.Info.RegistrationDate;
			bot.Info.MemberCategory = MemberCategory.GROUP;
			bot.Info.SelectedMemberCategory = MemberCategory.GROUP;
			bot.Achievements = pmcProfile.Achievements;
			bot.Stats.Eft.TotalInGameTime = pmcProfile.Stats.Eft.TotalInGameTime;
			bot.Stats.Eft.OverallCounters = pmcProfile.Stats.Eft.OverallCounters;

			this._squadRequestsCandidates[sessionID] = this._squadRequestsCandidates[sessionID] || [];
			this._squadRequestsCandidates[sessionID].push(bot);

			return;
		}
	}

	public confirmRecruitBot(sessionId: string, pid: string): boolean {
		const recruitList = this._squadRequestList[sessionId] || [];
		const idx = recruitList.findIndex(profile => profile._id == pid);
		if (idx < 0) {
			setTimeout(() => {
				this._sendMessage(sessionId, "Invite not found.");
			}, 500);
			return false;
		}

		const profile = recruitList[idx];

		this._AddProfile(sessionId, profile);
		this._SaveProfile(sessionId, profile).catch(e => {
			this.logUtil.error(e.message);
		});

		recruitList.splice(idx, 1);

		return true;
	}

	public declineRecruitBot(sessionId: string, pid: string) {
		const recruitList = this._squadRequestList[sessionId] || [];
		const idx = recruitList.findIndex(profile => profile._id == pid);
		if (idx > -1) {
			recruitList.splice(idx, 1);
		}
	}

	private _toggleScavSquad(sessionID: string, state: boolean) {
		this._mydb.settings = this._mydb.settings || {};
		this._mydb.settings[sessionID] = this._mydb.settings[sessionID] || {};

		this._mydb.settings[sessionID].scavsquad = state;

		if (this._mydb.settings) fs.writeFile(this._mydbplace + "settings.json", JSON.stringify(this._mydb.settings, null, 4)).catch(e => this.logUtil.error(e.message));
	}

	private _setMaxScavSquad(sessionID: string, max: number) {
		this._mydb.settings = this._mydb.settings || {};
		this._mydb.settings[sessionID] = this._mydb.settings[sessionID] || {};

		this._mydb.settings[sessionID].scavsquadmax = max;

		if (this._mydb.settings) fs.writeFile(this._mydbplace + "settings.json", JSON.stringify(this._mydb.settings, null, 4)).catch(e => this.logUtil.error(e.message));
	}

	private _setPickups(sessionID: string, nr: number) {
		this._mydb.settings = this._mydb.settings || {};
		this._mydb.settings[sessionID] = this._mydb.settings[sessionID] || {};

		this._mydb.settings[sessionID].pickups = nr;

		if (this._mydb.settings) fs.writeFile(this._mydbplace + "settings.json", JSON.stringify(this._mydb.settings, null, 4)).catch(e => this.logUtil.error(e.message));
	}

	public getScavSett(sessionID: string) {
		const sett = (this._mydb.settings && this._mydb.settings[sessionID]) || {};

		return {
			ScavSquad: sett.scavsquad,
			ScavSquadSize: sett.scavsquadmax,
			Pickups: sett.pickups || 0,
			Restrictions: sett.restrictions || false,
		};
	}
}
