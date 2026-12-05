'use strict';

import Homey from 'homey/lib/Homey';
import NodeInterface from './types/NodeInterface';
import PostNodeAction from './types/PostNodeAction';
import HttpClient from './HttpClient';
import { NodeInfoGet } from './types/NodeInfoGet';
import DucoApi from './types/DucoApi';
import DucoBox from '../types/DucoBox';

export default class DucoCommunicationPrintApi implements DucoApi {

    httpClient: HttpClient

    constructor(homey: Homey, ducoBox: DucoBox) {
        this.httpClient = new HttpClient(homey, ducoBox.hostname, ducoBox.useHttps);
    }

    private comfortTemperature?: number;
    private configReadAt = 0;

    async getNodes() : Promise<NodeInterface[]> {
        const response = await this.httpClient.get('/nodelist');
                
        const result = JSON.parse(response) as { nodelist: number[] };
        const nodes: NodeInterface[] = [];

        for (const node of result.nodelist) {
            const response  = await this.httpClient.get('/nodeinfoget?node=' + node);
                
            const result = JSON.parse(response) as NodeInfoGet;
            const mapped = this.toNodeInterface(result);
            if (result.devtype === 'BOX' && result.subtype === 17) {
                try {
                    mapped.Energy = JSON.parse(await this.httpClient.get('/boxinfoget'));
                    if (Date.now() - this.configReadAt >= 300000) {
                        this.configReadAt = Date.now();
                        try {
                            const config = JSON.parse(await this.httpClient.get('/boxconfigget'));
                            const value = config.Energy?.ComfortTemperature?.Val;
                            this.comfortTemperature = typeof value === 'number' && Number.isFinite(value) ? value : undefined;
                        } catch (error) {
                            this.comfortTemperature = undefined;
                            this.httpClient.homey.error('Energy configuration unavailable', error);
                        }
                    }
                    if (mapped.Energy) mapped.Energy.ComfortTemperature = this.comfortTemperature;
                } catch (error) {
                    this.httpClient.homey.error('Energy telemetry unavailable', error);
                }
            }
            nodes.push(mapped);
        }

        // Reuse the humidity node already read in this polling cycle.
        for (const box of nodes) {
            if (!box.Energy) continue;
            const sensor = nodes.find(n => n.General.Type.Val === 'UCRH' &&
                n.General.Parent.Val === box.Node && n.Node === 58);
            const value = sensor?.Sensor?.IaqRh?.Val;
            if (typeof value === 'number' && Number.isFinite(value)) box.Energy.MoistureDetection = value;
        }
        return nodes;
    }

    async setOverride(nodeId: number, value: number): Promise<void> {
        if (!Number.isInteger(value) || (value !== 255 && (value < 0 || value > 100))) {
            throw new Error('Invalid override value');
        }
        const response = await this.httpClient.get('/nodesetoverrule?node=' + nodeId + '&value=' + value);
        if (response.trim() !== 'SUCCESS') {
            throw new Error('Override response: ' + response);
        }
    }

    async postNodeAction(nodeId: number, postData: PostNodeAction) : Promise<void> {
        const response = await this.httpClient.get('/nodesetoperstate?node='+nodeId+'&value='+postData.Val+'&t=' + new Date().getTime())
        const isSuccess = response === `SUCCESS`;
        if (!isSuccess) {
            throw new Error('Error post node action.');
        }
    }

    private toNodeInterface(result: NodeInfoGet) : NodeInterface {
        return {
            Node: result.node,
            General: {
                Type: {
                    Val: result.devtype,
                },
                SubType: {
                    Val: result.subtype,
                },
                NetworkType: {
                    Val: result.netw,
                },
                Parent: {
                    Val: result.prnt,
                },
                Asso: {
                    Val: result.asso,
                },
                Name: {
                    Val: result.location,
                },
                Identify: {
                    Val: 0,
                },
            },
            Ventilation: {
                State: {
                    Val: result.state,
                },
                TimeStateRemain: {
                    Val: result.cntdwn,
                },
                TimeStateEnd: {
                    Val: result.endtime,
                },
                Mode: {
                    Val: result.mode,
                },
                FlowLvlTgt: {
                    Val: result.trgt,
                },
            },
            Sensor: {
                Rh: {
                    Val: result.rh
                },
                IaqRh: {
                    Val: result.snsr
                },
                Co2: {
                    Val: result.co2
                },
                IaqCo2: {
                    Val: result.snsr
                },
            },
        };
    }
}