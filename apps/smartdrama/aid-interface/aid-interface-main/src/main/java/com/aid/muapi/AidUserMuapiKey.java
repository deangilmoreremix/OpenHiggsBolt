package com.aid.muapi;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.ToString;

import java.util.Date;

/** One encrypted MuAPI key per user. */
@Data
@TableName("aid_user_muapi_key")
public class AidUserMuapiKey {
    @TableId(value = "user_id", type = IdType.INPUT)
    private Long userId;
    @ToString.Exclude
    private String keyCipher;
    private Date createTime;
    private Date updateTime;
}
