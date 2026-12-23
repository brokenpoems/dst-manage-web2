import React from "react";

import {Col, Row,} from "antd";
import GameLevels from "../GameLevels/index.jsx";
import GameArchive from "../GameArchive/index.jsx";
import OnlinePlayers from "../OnlinePlayers/index.jsx";

export default () => {

    return (
        <>
            <Row gutter={[16,16]}>
                <Col xs={24} sm={24} md={10} lg={10} xl={10}>
                    <GameArchive/>
                    <br/>
                    <GameLevels/>
                </Col>
                <Col xs={24} sm={24} md={14} lg={14} xl={14}>
                    <OnlinePlayers/>
                </Col>
            </Row>
        </>
    )
}
